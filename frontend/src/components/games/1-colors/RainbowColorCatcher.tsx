import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui';
import { FreePlayHint } from '@/components/games/shared/FreePlayHint';
import { useFreePlayHint } from '@/lib/games/useFreePlayHint';

const COLORS = [
  { name: "RED", value: "#ef4444" },
  { name: "BLUE", value: "#3b82f6" },
  { name: "GREEN", value: "#22c55e" },
  { name: "YELLOW", value: "#eab308" },
  { name: "PURPLE", value: "#a855f7" },
  { name: "ORANGE", value: "#f97316" },
  { name: "PINK", value: "#ec4899" },
  { name: "BROWN", value: "#8b4513" }
];

const WALKERS_POOL = ["🦄","🐶","🐱","🐰","🐼","🦊","🐸","🐵","🦁","🐯","🎈","🚂","🐧","🐨"];

interface Walker {
  id: string;
  char: string;
  bottom: number;
}

export interface RainbowColorCatcherHint {
  message: string;
  targetColorName: string;
}

export function getRainbowColorCatcherHint(answer: { name: string; value: string }): RainbowColorCatcherHint {
  return {
    message: `Tap the glowing ${answer.name} color square!`,
    targetColorName: answer.name,
  };
}

interface RainbowColorCatcherProps {
  onComplete?: (score?: number, maxScore?: number) => void;
  allowSkip?: boolean;
}

export function RainbowColorCatcher({ onComplete, allowSkip = true }: RainbowColorCatcherProps) {
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(30);
  const [gameRunning, setGameRunning] = useState(true);
  const [answer, setAnswer] = useState(COLORS[0]);
  const [options, setOptions] = useState<typeof COLORS>([]);
  const [message, setMessage] = useState("");
  const [walkers, setWalkers] = useState<Walker[]>([]);
  const [collectedAnimals, setCollectedAnimals] = useState<string[]>([]);
  const [showRainbow, setShowRainbow] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const attemptsRef = useRef(0);
  const canReplay = allowSkip !== false;

  useEffect(() => {
    const saved = localStorage.getItem("colorHighScore");
    if (saved) setHighScore(parseInt(saved, 10));
    newRound();
  }, []);

  const newRound = useCallback(() => {
    const shuffled = [...COLORS].sort(() => Math.random() - 0.5);
    const roundOptions = shuffled.slice(0, 4);
    setOptions(roundOptions);
    setAnswer(roundOptions[Math.floor(Math.random() * 4)]);
  }, []);

  // Timer effect
  useEffect(() => {
    if (!gameRunning || allowSkip === false) return;
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          setGameRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [allowSkip, gameRunning]);

  // Background walkers spawner
  useEffect(() => {
    if (!gameRunning) return;
    const interval = setInterval(() => {
      const char = WALKERS_POOL[Math.floor(Math.random() * WALKERS_POOL.length)];
      const newWalker: Walker = {
        id: Math.random().toString(36).substring(2, 9),
        char,
        bottom: Math.random() * 120
      };
      setWalkers(prev => [...prev, newWalker]);
      
      // Auto remove after animation completes (12s)
      setTimeout(() => {
        setWalkers(prev => prev.filter(w => w.id !== newWalker.id));
      }, 12000);
    }, 4000);
    return () => clearInterval(interval);
  }, [gameRunning]);

  const checkAnswer = (color: typeof COLORS[0]) => {
    if (!gameRunning || isCompleted) return;

    attemptsRef.current += 1;
    const reachedAssignedLimit = allowSkip === false && attemptsRef.current >= 10;

    if (color.name === answer.name) {
      const newScore = score + 1;
      setScore(newScore);
      setMessage("✅ Great Job!");
      
      if (newScore > highScore) {
        setHighScore(newScore);
        localStorage.setItem("colorHighScore", newScore.toString());
      }
      
      if (newScore % 5 === 0) {
        setCollectedAnimals(prev => [...prev, WALKERS_POOL[Math.floor(Math.random() * WALKERS_POOL.length)]]);
      }
      
      if (newScore % 10 === 0) {
        setShowRainbow(false);
        setTimeout(() => setShowRainbow(true), 50);
      }

      const reachedAssignedGoal = reachedAssignedLimit;
      if (reachedAssignedGoal) {
        setIsCompleted(true);
        setGameRunning(false);
      }
      
      if (!reachedAssignedGoal) setTimeout(newRound, 400);
    } else {
      const newLives = lives - 1;
      if (allowSkip !== false) setLives(newLives);
      setMessage("❌ Oops!");
      
      if (allowSkip === false) {
        if (reachedAssignedLimit) {
          setIsCompleted(true);
          setGameRunning(false);
        } else {
          setTimeout(newRound, 400);
        }
      } else if (newLives <= 0) {
        setGameRunning(false);
      } else {
        setTimeout(newRound, 400);
      }
    }
  };

  const restartGame = () => {
    setScore(0);
    setLives(3);
    setTimeLeft(30);
    setGameRunning(true);
    setIsCompleted(false);
    setCollectedAnimals([]);
    setMessage("");
    attemptsRef.current = 0;
    newRound();
  };

  const correctItems = score;
  const totalItems = allowSkip === false ? 10 : attemptsRef.current;
  const hintDetails = getRainbowColorCatcherHint(answer);
  const hint = useFreePlayHint({
    autoReveal: true,
    enabled: allowSkip !== false && gameRunning && !isCompleted,
    resetKey: `${answer.name}-${score}`,
  });

  return (
    <div {...hint.containerProps} className="w-full max-w-4xl mx-auto h-[600px] flex flex-col relative rounded-3xl overflow-hidden shadow-xl border-4 border-white" style={{ background: 'linear-gradient(#dff6ff, #fffde8)' }}>
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes walk {
            from { left: -100px; }
            to { left: 110%; }
        }
        @keyframes rainbowMove {
            0% { left: -100%; opacity: 0; }
            30% { opacity: 1; }
            100% { left: 100%; opacity: 0; }
        }
        .rcc-walker {
            position: absolute;
            font-size: 60px;
            animation: walk 12s linear forwards;
            pointer-events: none;
        }
        .rcc-rainbow {
            position: absolute;
            top: 20%;
            left: -100%;
            width: 100%;
            font-size: 120px;
            pointer-events: none;
            opacity: 0;
            white-space: nowrap;
        }
        .rcc-rainbow.show {
            animation: rainbowMove 3s ease;
        }
      `}} />

      {/* Top Bar */}
      <div className="relative w-full flex flex-wrap justify-center items-center gap-4 p-4 text-lg md:text-xl font-bold text-gray-700 bg-white/50 backdrop-blur-sm z-20 shrink-0">
        <div>⭐ Score: {score}</div>
        <div>🏆 High Score: {highScore}</div>
        <div>⏱️ {timeLeft}</div>
        <div>{'❤️'.repeat(lives)}</div>
        
        {onComplete && allowSkip !== false && (
          <Button 
            variant="default" 
            className="absolute top-3 right-4 bg-orange-500 hover:bg-orange-600 font-bold rounded-xl shadow-[0_4px_0_0_#e68a00] text-white px-4 py-2 z-20 hidden md:flex"
            onClick={() => onComplete()}
          >
            Next Game ➡️
          </Button>
        )}
      </div>
      
      {/* Mobile Next button */}
      {onComplete && allowSkip !== false && (
        <Button 
          variant="default" 
          className="bg-orange-500 hover:bg-orange-600 font-bold rounded-xl shadow-[0_4px_0_0_#e68a00] text-white px-4 py-2 z-20 md:hidden mx-auto mt-2"
          onClick={() => onComplete()}
        >
          Next Game ➡️
        </Button>
      )}

      {/* Game Header & Target */}
      <div className="text-center mt-6 z-10 px-4">
        <h1 className="text-3xl md:text-4xl font-display font-bold text-gray-800 mb-4 drop-shadow-md">🌈 Rainbow Color Catcher</h1>
        
        {gameRunning ? (
          <div className="text-3xl md:text-4xl font-bold mb-4 drop-shadow-sm">
            Find: <span style={{ color: answer.value }}>{answer.name}</span>
          </div>
        ) : isCompleted ? (
          <div className="text-3xl md:text-4xl font-bold mb-4 flex flex-col items-center bg-white/80 p-6 rounded-2xl drop-shadow-lg mx-auto max-w-sm">
            🎉 Great job!<br />
            <span className="text-2xl mt-2 text-gray-600">You answered {correctItems} correctly out of {totalItems}.</span>
            {onComplete && (
              <Button size="lg" variant="jungle" className="mt-4 rounded-full px-8 text-xl" onClick={() => onComplete(correctItems, totalItems)}>
                Continue
              </Button>
            )}
          </div>
        ) : (
          <div className="text-3xl md:text-4xl font-bold mb-4 flex flex-col items-center bg-white/80 p-6 rounded-2xl drop-shadow-lg mx-auto max-w-sm">
            🎉 Game Over!<br/>
            <span className="text-2xl mt-2 text-gray-600">Final Score: {score}</span>
            {canReplay && (
              <Button size="lg" variant="jungle" className="mt-4 rounded-full px-8 text-xl" onClick={restartGame}>Play Again</Button>
            )}
            {allowSkip === false && onComplete && (
              <Button size="lg" variant="outline" className="mt-4 rounded-full px-8 text-xl" onClick={() => onComplete(correctItems, Math.max(1, totalItems))}>
                Continue
              </Button>
            )}
          </div>
        )}
        
        <div className="h-10 text-2xl font-bold drop-shadow-sm">{message}</div>
        <FreePlayHint
          showHintText={false}
          enabled={allowSkip !== false && gameRunning && !isCompleted}
          hintReady={hint.hintReady}
          hintVisible={hint.hintVisible}
          hintText={hintDetails.message}
          onReveal={hint.revealHint}
          onDismiss={hint.dismissHint}
          className="mt-1"
        />
      </div>

      {/* Grid */}
      <div className="flex-1 flex justify-center items-center z-10 px-4 pb-20">
        {gameRunning && (
          <div className="grid grid-cols-2 gap-4 w-full max-w-xs md:max-w-sm">
            {options.map((opt, i) => {
              const isHinted = hint.hintVisible && opt.name === hintDetails.targetColorName;
              return (
              <button
                key={i}
                data-hint-highlighted={isHinted ? 'true' : undefined}
                className={`h-28 md:h-32 rounded-3xl cursor-pointer transition-transform hover:scale-105 active:scale-95 shadow-[0_6px_0_0_rgba(0,0,0,0.15)] border-4 border-white/50 ${isHinted ? 'ring-4 ring-amber-400 animate-pulse scale-105' : ''}`}
                style={{ backgroundColor: opt.value }}
                onClick={() => checkAnswer(opt)}
              />
              );
            })}
          </div>
        )}
      </div>

      {/* Collected Animals */}
      <div className="absolute bottom-[100px] left-0 w-full text-center text-5xl min-h-[60px] z-10 pointer-events-none px-4 drop-shadow-lg">
        {collectedAnimals.join('')}
      </div>

      {/* Walkers */}
      {walkers.map(w => (
        <div key={w.id} className="rcc-walker drop-shadow-xl" style={{ bottom: `${w.bottom}px` }}>
          {w.char}
        </div>
      ))}

      {/* Rainbow */}
      <div className={`rcc-rainbow ${showRainbow ? 'show' : ''} z-30 drop-shadow-2xl`}>
        🌈🌈🌈🌈🌈🌈🌈🌈
      </div>

    </div>
  );
}
