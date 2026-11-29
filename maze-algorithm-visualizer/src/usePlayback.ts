import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { History, type Timeline } from './engine/history';
export function usePlayback(timeline: Timeline | null) {
  const history = useMemo(() => (timeline ? new History(timeline) : null), [timeline]);
  const [position, setPosition] = useState(-1),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(20),
    [pauseStages, setPauseStages] = useState(false);
  const active = useRef(history);
  active.current = history;
  const seek = useCallback(
    (n: number) => {
      if (!history) return;
      history.seek(n);
      setPosition(history.position);
      setPlaying(false);
    },
    [history],
  );
  useEffect(() => {
    setPlaying(false);
    setPosition(-1);
  }, [history]);
  useEffect(() => {
    if (!playing || !history) return;
    const timer = window.setInterval(() => {
      if (active.current !== history) return;
      const next = history.position + 1;
      const events = history.timeline.events;
      if (next >= events.length) {
        setPlaying(false);
        return;
      }
      const boundary =
        history.position >= 0 && events[next].stage !== events[history.position].stage;
      history.seek(next);
      setPosition(next);
      if ((pauseStages && boundary) || next === events.length - 1) setPlaying(false);
    }, 1000 / speed);
    return () => window.clearInterval(timer);
  }, [history, playing, speed, pauseStages]);
  return {
    history,
    position,
    playing,
    setPlaying,
    speed,
    setSpeed,
    pauseStages,
    setPauseStages,
    seek,
  };
}
