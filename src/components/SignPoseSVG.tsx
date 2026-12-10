import React from 'react';
import { FingerState, HandPoseVisual } from '../types/signspeak';

interface SignPoseSVGProps {
  visual: HandPoseVisual;
  label?: string;
  className?: string;
}

function fingerHeight(state: FingerState, fullLen: number): number {
  if (state === 'open') return fullLen;
  if (state === 'half') return fullLen * 0.56;
  return fullLen * 0.24;
}

export const SignPoseSVG: React.FC<SignPoseSVGProps> = ({
  visual,
  label,
  className = 'w-28 h-28',
}) => {
  const isDown = visual.thumbDirection === 'down';
  const spreadOffset = visual.spread ? 4.5 : 0;

  const indexLen = fingerHeight(visual.index, 42);
  const middleLen = fingerHeight(visual.middle, 46);
  const ringLen = fingerHeight(visual.ring, 42);
  const pinkyLen = fingerHeight(visual.pinky, 33);

  const fingerFill = (state: FingerState) =>
    state === 'open'
      ? 'fill-blue-400/25 stroke-blue-400'
      : state === 'half'
      ? 'fill-violet-400/25 stroke-violet-400'
      : 'fill-slate-700/60 stroke-slate-500';

  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role="img"
      aria-label={label ? `${label} hand posture illustration` : 'Hand posture illustration'}
    >
      <defs>
        <linearGradient id="palmGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.18" />
        </linearGradient>
      </defs>

      {/* Secondary hand silhouette for two-hand signs */}
      {visual.twoHands && (
        <g transform="translate(-14, 16) rotate(-14 60 80)" opacity="0.55">
          <rect
            x="38"
            y="64"
            width="44"
            height="34"
            rx="11"
            className="fill-violet-500/20 stroke-violet-400"
            strokeWidth="1.75"
            strokeDasharray="3 2"
          />
          <rect
            x="40"
            y="42"
            width="9"
            height="24"
            rx="4.5"
            className="fill-violet-500/15 stroke-violet-400"
            strokeWidth="1.5"
          />
          <rect
            x="51"
            y="38"
            width="9"
            height="28"
            rx="4.5"
            className="fill-violet-500/15 stroke-violet-400"
            strokeWidth="1.5"
          />
          <rect
            x="62"
            y="41"
            width="9"
            height="25"
            rx="4.5"
            className="fill-violet-500/15 stroke-violet-400"
            strokeWidth="1.5"
          />
        </g>
      )}

      <g transform={isDown ? 'rotate(180 60 66)' : undefined}>
        {/* Palm */}
        <rect
          x="39"
          y="58"
          width="42"
          height="42"
          rx="12"
          fill="url(#palmGrad)"
          className="stroke-blue-400/80"
          strokeWidth="2"
        />

        {/* Index Finger */}
        <rect
          x={40 - spreadOffset}
          y={60 - indexLen}
          width="9"
          height={indexLen + 4}
          rx="4.5"
          className={fingerFill(visual.index)}
          strokeWidth="1.75"
        />

        {/* Middle Finger */}
        <rect
          x={50.5 - spreadOffset * 0.35}
          y={60 - middleLen}
          width="9"
          height={middleLen + 4}
          rx="4.5"
          className={fingerFill(visual.middle)}
          strokeWidth="1.75"
        />

        {/* Ring Finger */}
        <rect
          x={61 + spreadOffset * 0.35}
          y={60 - ringLen}
          width="9"
          height={ringLen + 4}
          rx="4.5"
          className={fingerFill(visual.ring)}
          strokeWidth="1.75"
        />

        {/* Pinky Finger */}
        <rect
          x={71.5 + spreadOffset}
          y={61 - pinkyLen}
          width="8.5"
          height={pinkyLen + 4}
          rx="4.25"
          className={fingerFill(visual.pinky)}
          strokeWidth="1.75"
        />

        {/* Thumb */}
        {visual.thumbDirection === 'in' ? (
          <rect
            x="36"
            y="69"
            width="24"
            height="9"
            rx="4.5"
            className={fingerFill(visual.thumb)}
            strokeWidth="1.75"
          />
        ) : visual.thumbDirection === 'up' ? (
          <rect
            x="28"
            y={visual.thumb === 'open' ? 35 : 54}
            width="10"
            height={visual.thumb === 'open' ? 34 : 18}
            rx="5"
            className={fingerFill(visual.thumb)}
            strokeWidth="1.75"
          />
        ) : (
          <g transform="rotate(-38 38 78)">
            <rect
              x="26"
              y={visual.thumb === 'open' ? 48 : 64}
              width="10"
              height={visual.thumb === 'open' ? 32 : 18}
              rx="5"
              className={fingerFill(visual.thumb)}
              strokeWidth="1.75"
            />
          </g>
        )}
      </g>

      {/* Motion hint arrow */}
      {visual.motion === 'wave' && (
        <path
          d="M22 24 Q30 16 38 24 M82 24 Q90 16 98 24"
          fill="none"
          stroke="#60A5FA"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      )}
      {visual.motion === 'circle' && (
        <path
          d="M88 30 A14 14 0 1 1 78 20"
          fill="none"
          stroke="#A78BFA"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      )}
      {visual.motion === 'forward' && (
        <path
          d="M88 34 L102 22 M102 22 L92 22 M102 22 L102 32"
          fill="none"
          stroke="#60A5FA"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {visual.motion === 'down' && (
        <path
          d="M98 34 L98 56 M98 56 L92 50 M98 56 L104 50"
          fill="none"
          stroke="#A78BFA"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {visual.motion === 'tap' && (
        <circle
          cx="94"
          cy="34"
          r="5"
          fill="none"
          stroke="#60A5FA"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
      )}
    </svg>
  );
};
