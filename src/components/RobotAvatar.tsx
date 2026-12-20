export type RobotMood = 'working' | 'done' | 'idle' | 'blocked';
export type RobotBadge = 'done' | 'working' | 'needs_you' | null;

export interface RobotAvatarProps {
  size?: number;
  mood: RobotMood;
  leader?: boolean;
  badge?: RobotBadge;
  title?: string;
}

const EYE_STYLE: Record<RobotMood, { rx: number; ry: number; fill: string }> = {
  working: { rx: 2.6, ry: 2.6, fill: 'var(--fg)' },
  done: { rx: 3, ry: 1, fill: 'var(--green)' },
  idle: { rx: 3, ry: 0.9, fill: 'var(--grey)' },
  blocked: { rx: 2.6, ry: 2.6, fill: 'var(--red-text)' },
};

const BADGE_STYLE: Record<
  Exclude<RobotBadge, null>,
  { glyph: string; bg: string; color: string }
> = {
  done: { glyph: '✓', bg: 'var(--green)', color: 'var(--bg)' },
  working: { glyph: '●', bg: 'var(--fg)', color: 'var(--bg)' },
  needs_you: { glyph: '!', bg: 'var(--red)', color: 'var(--fg)' },
};

export function RobotAvatar({
  size = 44,
  mood,
  leader = false,
  badge = null,
  title,
}: RobotAvatarProps) {
  const eye = EYE_STYLE[mood];
  const badgeLook = badge ? BADGE_STYLE[badge] : null;
  const badgeSize = Math.max(16, Math.round(size * 0.45));

  return (
    <span
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      style={{
        position: 'relative',
        display: 'inline-flex',
        width: size,
        height: size,
        flex: `0 0 ${size}px`,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <line x1={20} y1={4} x2={20} y2={10} stroke="var(--fg)" strokeWidth={2} />
        <circle cx={20} cy={4} r={3} fill={leader ? 'var(--red)' : 'var(--fg)'} />
        <rect x={5} y={10} width={30} height={26} rx={10} fill="var(--fg)" />
        <rect x={9} y={15} width={22} height={14} rx={6} fill="var(--bg)" />
        <ellipse cx={15} cy={22} rx={eye.rx} ry={eye.ry} fill={eye.fill} />
        <ellipse cx={25} cy={22} rx={eye.rx} ry={eye.ry} fill={eye.fill} />
      </svg>
      {badgeLook && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: -4,
            bottom: -2,
            width: badgeSize,
            height: badgeSize,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: badgeLook.bg,
            color: badgeLook.color,
            border: '2px solid var(--s1)',
            fontFamily: 'var(--font-mono)',
            fontSize: Math.max(10, Math.round(badgeSize * 0.55)),
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          {badgeLook.glyph}
        </span>
      )}
    </span>
  );
}
