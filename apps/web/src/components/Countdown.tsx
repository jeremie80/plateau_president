import { useNow } from '../hooks/useNow';
import { secondsLeft } from '../presentation/format';

export function Countdown({ deadline, label }: { deadline: number; label?: string }) {
  const now = useNow();
  const seconds = secondsLeft(deadline, now);
  return (
    <span
      className={`countdown${seconds <= 5 ? ' countdown--urgent' : ''}`}
      role="timer"
      aria-live="off"
    >
      {label ? `${label} ` : ''}
      {seconds} s
    </span>
  );
}
