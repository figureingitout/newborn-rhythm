import React from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';

const ok = (d?: Date | null) => !!d && !isNaN(+d) && d.getFullYear() >= 2000;

export function DateField({ t, value, onChange, max }: any) {
  const v: Date = ok(value) ? value : new Date();
  return (
    <DateTimePicker
      value={v}
      mode="date"
      display="compact"
      maximumDate={max}
      themeVariant={t.dark ? 'dark' : 'light'}
      onChange={(_e: any, d?: Date) => {
        if (!ok(d)) return;
        onChange(new Date(d!.getFullYear(), d!.getMonth(), d!.getDate(), v.getHours(), v.getMinutes()));
      }}
    />
  );
}

export function TimeField({ t, value, onChange, spinner }: any) {
  const v: Date = ok(value) ? value : new Date();
  return (
    <DateTimePicker
      value={v}
      mode="time"
      display={spinner ? "spinner" : "compact"}
      style={spinner ? { width: 190, height: 120 } : undefined}
      themeVariant={t.dark ? 'dark' : 'light'}
      onChange={(_e: any, d?: Date) => {
        if (!d || isNaN(+d)) return;
        onChange(new Date(v.getFullYear(), v.getMonth(), v.getDate(), d.getHours(), d.getMinutes()));
      }}
    />
  );
}
