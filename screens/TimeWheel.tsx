import React, { useEffect, useRef, useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import { logTime } from '../lib/timeLog';

export default function TimeWheel({ t, value, onChange }: any) {
  const v: Date = value instanceof Date && !isNaN(+value) ? value : new Date();
  const vref = useRef(v);
  vref.current = v;
  const init = useRef(v);
  const mine = useRef<number | null>(null);
  const timer = useRef<any>(null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (mine.current !== null && mine.current === +v) return;
    init.current = v;
    setKey((k) => k + 1);
  }, [+v]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const commit = (d: Date) => {
    const b = vref.current;
    mine.current = +new Date(b.getFullYear(), b.getMonth(), b.getDate(), d.getHours(), d.getMinutes());
    logTime('wheel set ' + d.getHours() + ':' + d.getMinutes());
    onChange((p: Date) => new Date(p.getFullYear(), p.getMonth(), p.getDate(), d.getHours(), d.getMinutes()));
  };
  return (
    <DateTimePicker
      key={key}
      value={init.current}
      mode="time"
      display="spinner"
      style={{ width: 190, height: 120 }}
      themeVariant={t.dark ? 'dark' : 'light'}
      onChange={(_e: any, d?: Date) => {
        if (!d || isNaN(+d)) return;
        logTime('wheel moved ' + d.toLocaleString());
        clearTimeout(timer.current);
        timer.current = setTimeout(() => commit(d), 400);
      }}
    />
  );
}
