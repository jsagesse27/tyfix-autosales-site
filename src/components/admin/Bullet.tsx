/** Round route bullet, the admin's navigation mark. `line` is the TyFix dark red. */
type Tone = 'line' | 'idle' | 'white' | 'hollow';

const TONES: Record<Tone, string> = {
  line: 'bg-lot-line text-white',
  idle: 'bg-lot-idle text-white',
  white: 'bg-white text-lot-ink',
  hollow: 'border-2 border-current text-current',
};

export default function Bullet({
  letter,
  tone = 'idle',
  size = 32,
  className = '',
}: {
  letter: string;
  tone?: Tone;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none ${TONES[tone]} ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}
    >
      {letter}
    </span>
  );
}
