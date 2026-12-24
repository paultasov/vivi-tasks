import { useEffect, useId, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { CalendarDays } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import { ru } from 'react-day-picker/locale';
import 'react-day-picker/style.css';
import './date-input.css';

// Dates are calendar values, without conversion to UTC (which can shift a day).
export function parseCalendarDate(value: string): Date | undefined {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const local = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!iso && !local) return;
  const [year, month, day] = iso ? [+iso[1], +iso[2], +iso[3]] : [+local![3], +local![2], +local![1]];
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}
const isoDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const displayDate = (value: string) => value ? value.split('-').reverse().join('.') : '';

/** UI kit Calendar / Date picker 235:32676, day variants 233:30059–30074. */
export function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(displayDate(value));
  const [open, setOpen] = useState(false);
  const lastSent = useRef(value);
  useEffect(() => {
    if (value !== lastSent.current) setDraft(displayDate(value));
    lastSent.current = value;
  }, [value]);
  const selected = parseCalendarDate(value);
  const today = parseCalendarDate(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date()))!;
  const invalid = draft !== '' && !parseCalendarDate(draft);
  const commit = (next: string) => { lastSent.current = next; onChange(next); };
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Anchor asChild>
      <div className="date-input" data-open={open}>
        <input aria-label={label} type="text" placeholder="ДД.ММ.ГГГГ" autoComplete="off"
          value={draft} aria-invalid={invalid || undefined} aria-describedby={invalid ? id : undefined}
          onKeyDown={event => { if (event.key === 'ArrowDown' && event.altKey) { event.preventDefault(); setOpen(true); } }}
          onChange={event => {
            const text = event.target.value;
            const date = parseCalendarDate(text);
            setDraft(date ? displayDate(isoDate(date)) : text);
            commit(date ? isoDate(date) : '');
          }} />
        <Popover.Trigger asChild><button type="button" className="date-calendar-trigger" aria-label={`Открыть календарь: ${label}`}><CalendarDays size={16} /></button></Popover.Trigger>
        {invalid && <span id={id} className="sr-only">Введите дату в формате ДД.ММ.ГГГГ</span>}
      </div>
    </Popover.Anchor>
    <Popover.Portal>
      <Popover.Content className="date-calendar" aria-label={`Календарь: ${label}`} align="start" sideOffset={8} collisionPadding={12}>
        <DayPicker mode="single" locale={ru} today={today} defaultMonth={selected ?? today} selected={selected}
          autoFocus showOutsideDays navLayout="around"
          onSelect={date => { if (!date) return; const next = isoDate(date); setDraft(displayDate(next)); commit(next); setOpen(false); }}
          labels={{ labelPrevious: () => 'Предыдущий месяц', labelNext: () => 'Следующий месяц' }} />
        <div className="date-calendar-actions">
          <button type="button" onClick={() => { setDraft(''); commit(''); setOpen(false); }}>Очистить</button>
          <button type="button" onClick={() => { const next = isoDate(today); setDraft(displayDate(next)); commit(next); setOpen(false); }}>Сегодня</button>
        </div>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
