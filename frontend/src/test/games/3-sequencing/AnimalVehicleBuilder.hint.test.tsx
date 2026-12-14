import type React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AnimalVehicleBuilder,
  getAnimalVehicleBuilderHint,
} from '@/components/games/3-sequencing/AnimalVehicleBuilder';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('framer-motion', async () => {
  const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

describe('AnimalVehicleBuilder free-play idle hints', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('limits every picture puzzle to three or four pieces', async () => {
    const gameModule = await import('@/components/games/3-sequencing/AnimalVehicleBuilder');
    const puzzleDefinitions = (gameModule as unknown as {
      ANIMAL_VEHICLE_BUILDER_PUZZLES?: Array<{ parts: number }>;
    }).ANIMAL_VEHICLE_BUILDER_PUZZLES ?? [];

    expect(puzzleDefinitions.map(({ parts }) => parts)).toEqual([3, 3, 4, 4, 4, 4]);
  });

  it('builds a hint for the next puzzle piece', () => {
    expect(getAnimalVehicleBuilderHint(0, 3)).toEqual({
      message: 'Tap piece #1 (left-to-right) to build the picture!',
      targetOrderIndex: 0,
    });
    expect(getAnimalVehicleBuilderHint(3, 3)).toBeNull();
  });

  it('shows the hint only after 6s of inactivity in Free Play and highlights the next piece', () => {
    vi.useFakeTimers();
    const { container } = render(<AnimalVehicleBuilder allowSkip={true} />);

    expect(screen.queryByTestId('free-play-hint-button')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6000);
    });

    expect(screen.queryByTestId('free-play-hint-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('free-play-hint-banner')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-hint-highlighted="true"]')).toHaveLength(1);
  });

  it('renders picture puzzle pieces with accessible names', () => {
    const { container } = render(<AnimalVehicleBuilder allowSkip={true} />);

    const pieceButton = screen.getAllByRole('button', {
      name: /^Piece \d+ of \d+ from .+$/,
    })[0];

    expect(pieceButton.querySelector('img')).toHaveAttribute(
      'src',
      expect.stringMatching(/^\/assets\/animal-vehicle-builder\//),
    );
    expect(container.querySelector('img')).toBeInTheDocument();
  });

  it('shows the full picture guide for the active puzzle', () => {
    render(<AnimalVehicleBuilder allowSkip={true} />);

    expect(screen.getByText('Picture guide')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^What to build: .+$/ })).toHaveAttribute(
      'src',
      expect.stringMatching(/^\/assets\/animal-vehicle-builder\//),
    );
  });

  it('never shows hints in assigned quiz mode', () => {
    vi.useFakeTimers();
    render(<AnimalVehicleBuilder allowSkip={false} />);

    act(() => {
      vi.advanceTimersByTime(15000);
    });

    expect(screen.queryByTestId('free-play-hint-button')).not.toBeInTheDocument();
  });

  it('always uses three four-piece puzzles in assigned quiz mode for a consistent max score of 12', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    for (let run = 0; run < 5; run += 1) {
      const { unmount } = render(<AnimalVehicleBuilder allowSkip={false} onComplete={onComplete} />);

      for (let level = 1; level <= 3; level += 1) {
        const pieces = screen.getAllByRole('button', {
          name: /^Piece \d+ of \d+ from .+$/,
        });
        expect(pieces).toHaveLength(4);
        for (const piece of pieces) {
          fireEvent.click(piece);
        }
        if (level < 3) {
          act(() => {
            vi.advanceTimersByTime(2500);
          });
          act(() => {
            vi.advanceTimersByTime(1000);
          });
        } else {
          act(() => {
            vi.advanceTimersByTime(1000);
          });
        }
      }

      fireEvent.click(screen.getByRole('button', { name: /Next Game/i }));
      const lastCall = onComplete.mock.calls.at(-1);
      expect(lastCall?.[1]).toBe(12);
      unmount();
    }
  });
});
