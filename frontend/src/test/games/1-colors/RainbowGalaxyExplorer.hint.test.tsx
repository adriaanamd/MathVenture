import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getRainbowGalaxyExplorerHint,
  RainbowGalaxyExplorer,
} from '@/components/games/1-colors/RainbowGalaxyExplorer';

describe('RainbowGalaxyExplorer free-play idle hints', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('builds a hint for the current galaxy target', () => {
    expect(
      getRainbowGalaxyExplorerHint({ name: 'red', planet: 'Mars Red', hex: '#ef4444' }),
    ).toEqual({
      message: 'Collect the glowing RED asteroid for Mars Red!',
      targetColorHex: '#ef4444',
    });
  });

  it('shows the hint only after 6s of inactivity in Free Play and highlights the target asteroid', () => {
    vi.useFakeTimers();
    const { container } = render(<RainbowGalaxyExplorer />);

    fireEvent.click(screen.getByText(/Bunny/));

    expect(screen.queryByTestId('free-play-hint-button')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6000);
    });

    expect(screen.queryByTestId('free-play-hint-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('free-play-hint-banner')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-hint-highlighted="true"]')).toHaveLength(1);
  });

  it('never shows hints in assigned quiz mode', () => {
    vi.useFakeTimers();
    render(<RainbowGalaxyExplorer allowSkip={false} />);

    fireEvent.click(screen.getByText(/Bunny/));

    act(() => {
      vi.advanceTimersByTime(15000);
    });

    expect(screen.queryByTestId('free-play-hint-button')).not.toBeInTheDocument();
  });

  it('does not time out in assigned quiz mode and always reports a max score of 3', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const { container } = render(<RainbowGalaxyExplorer allowSkip={false} onComplete={onComplete} />);

    fireEvent.click(screen.getByText(/Bunny/));

    act(() => {
      vi.advanceTimersByTime(35000);
    });

    expect(screen.queryByText(/EXPLORATION COMPLETE/i)).not.toBeInTheDocument();

    for (let round = 0; round < 3; round += 1) {
      const asteroid = container.querySelector('.grid.grid-cols-2 > div');
      expect(asteroid).not.toBeNull();
      fireEvent.click(asteroid!);
    }

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(onComplete).toHaveBeenCalledWith(expect.any(Number), 3);
  });
});
