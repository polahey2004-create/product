"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { moscowDateLabelFromInput, moscowDateTimeInputFromInstant, moscowTodayInput } from "@/lib/invitations/event-time";
import { calendarDateKey, getCalendarMonth, shiftCalendarMonth } from "@/lib/invitations/calendar";

type Panel = "date" | "time";
type TimePart = "hour" | "minute";

const WEEKDAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const TIME_ROW_HEIGHT = 36;

function datePart(value: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? value.slice(0, 10) : "";
}

function timePart(value: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? value.slice(11) : "";
}

function formatTime(value: string) {
  const [hour, minute] = value.split(":");
  return hour && minute ? `${hour}:${minute}` : "Указать время";
}

export function EventDateTimePicker({
  value,
  onChange,
  invalid = false,
  errorId,
}: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  errorId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>("date");
  const [draftDate, setDraftDate] = useState(() => datePart(value));
  const [draftTime, setDraftTime] = useState(() => timePart(value) || moscowDateTimeInputFromInstant(new Date().toISOString()).slice(11) || "12:00");
  const calendarRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLDivElement>(null);
  const minuteRef = useRef<HTMLDivElement>(null);
  const monthRefs = useRef(new Map<string, HTMLDivElement>());
  const timeScrollFrame = useRef<number | null>(null);
  const selectedDate = datePart(value);
  const selectedTime = timePart(value);
  const anchorDate = draftDate || moscowTodayInput();
  const anchorMonth = anchorDate.slice(0, 7);

  const months = useMemo(() => {
    const current = moscowTodayInput().slice(0, 7);
    const start = shiftCalendarMonth(anchorMonth, -12);
    const end = shiftCalendarMonth(current > anchorMonth ? current : anchorMonth, 24);
    const result: string[] = [];
    let month = start;
    while (month <= end && result.length < 72) {
      result.push(month);
      month = shiftCalendarMonth(month, 1);
    }
    return result;
  }, [anchorDate, anchorMonth]);

  useEffect(() => {
    if (!open) {
      setDraftDate(selectedDate);
      setDraftTime(selectedTime || moscowDateTimeInputFromInstant(new Date().toISOString()).slice(11) || "12:00");
    }
  }, [open, selectedDate, selectedTime]);

  useEffect(() => {
    if (!open) return;
    if (panel === "date") {
      const scroller = calendarRef.current;
      const month = monthRefs.current.get(anchorMonth);
      if (scroller && month) scroller.scrollTop = month.offsetTop - scroller.offsetTop;
      return;
    }
    if (hourRef.current) hourRef.current.scrollTop = Number(draftTime.slice(0, 2)) * TIME_ROW_HEIGHT;
    if (minuteRef.current) minuteRef.current.scrollTop = Number(draftTime.slice(3, 5)) * TIME_ROW_HEIGHT;
  }, [open, panel, anchorMonth]);

  useEffect(() => () => {
    if (timeScrollFrame.current !== null) cancelAnimationFrame(timeScrollFrame.current);
  }, []);

  function openPicker(nextPanel: Panel) {
    if (!open) {
      setDraftDate(selectedDate);
      setDraftTime(selectedTime || moscowDateTimeInputFromInstant(new Date().toISOString()).slice(11) || "12:00");
    }
    setPanel(nextPanel);
    setOpen(true);
  }

  function setTime(part: TimePart, value: number) {
    const [hour, minute] = draftTime.split(":").map(Number);
    const next = part === "hour" ? `${String(value).padStart(2, "0")}:${String(minute || 0).padStart(2, "0")}` : `${String(hour || 0).padStart(2, "0")}:${String(value).padStart(2, "0")}`;
    setDraftTime(next);
  }

  function scrollTimeColumn(part: TimePart, node: HTMLDivElement) {
    if (timeScrollFrame.current !== null) cancelAnimationFrame(timeScrollFrame.current);
    timeScrollFrame.current = requestAnimationFrame(() => {
      const max = part === "hour" ? 23 : 59;
      const value = Math.max(0, Math.min(max, Math.round(node.scrollTop / TIME_ROW_HEIGHT)));
      setTime(part, value);
    });
  }

  function handleTimeKeys(event: KeyboardEvent<HTMLDivElement>, part: TimePart) {
    const maximum = part === "hour" ? 23 : 59;
    const current = Number(part === "hour" ? draftTime.slice(0, 2) : draftTime.slice(3, 5));
    let next: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = Math.min(maximum, current + 1);
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = Math.max(0, current - 1);
    if (event.key === "PageDown") next = Math.min(maximum, current + 5);
    if (event.key === "PageUp") next = Math.max(0, current - 5);
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = maximum;
    if (next === null) return;
    event.preventDefault();
    setTime(part, next);
    const node = part === "hour" ? hourRef.current : minuteRef.current;
    if (node) node.scrollTo({ top: next * TIME_ROW_HEIGHT, behavior: "smooth" });
  }

  function handleCalendarKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!draftDate) return;
    const movement: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const shift = movement[event.key];
    if (shift === undefined) return;
    event.preventDefault();
    const [year, month, day] = draftDate.split("-").map(Number);
    const next = new Date(Date.UTC(year, month - 1, day + shift));
    setDraftDate(calendarDateKey(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()));
  }

  return (
    <div className="event-date-time-picker">
      <div className="radar-create__datetime" role="group" aria-labelledby="event-date-label" aria-describedby={errorId}>
        <button className="radar-create__datetime-control" type="button" aria-expanded={open && panel === "date"} aria-controls="event-date-time-picker-panel" aria-invalid={invalid} onClick={() => openPicker("date")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4M16.5 3v4M4 9.5h16" /></svg>
          <span>{selectedDate ? moscowDateLabelFromInput(selectedDate) : "Указать дату"}</span>
        </button>
        <button className="radar-create__datetime-control" type="button" aria-expanded={open && panel === "time"} aria-controls="event-date-time-picker-panel" aria-invalid={invalid} onClick={() => openPicker("time")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          <span>{selectedTime ? formatTime(selectedTime) : "Указать время"}</span>
        </button>
      </div>
      {open ? (
        <section id="event-date-time-picker-panel" className="event-date-time-picker__panel" aria-label="Выбор даты и времени">
          <div className="event-date-time-picker__tabs" role="tablist" aria-label="Выбрать дату или время">
            <button type="button" role="tab" aria-selected={panel === "date"} onClick={() => setPanel("date")}>Дата</button>
            <button type="button" role="tab" aria-selected={panel === "time"} onClick={() => setPanel("time")}>Время</button>
          </div>
          {panel === "date" ? (
            <div ref={calendarRef} className="event-date-time-picker__calendar-scroll" role="region" aria-label="Календарь, месяцы прокручиваются вертикально" tabIndex={0} onKeyDown={handleCalendarKeys}>
              {months.map((monthKey) => {
                const { year, month, monthName, offsetFromMonday, dayCount } = getCalendarMonth(monthKey);
                return (
                  <div key={monthKey} ref={(node) => { if (node) monthRefs.current.set(monthKey, node); else monthRefs.current.delete(monthKey); }} className="event-date-time-picker__month" data-month={monthKey}>
                    <h3>{monthName} {year}</h3>
                    <div className="event-date-time-picker__weekdays" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
                    <div className="event-date-time-picker__days">
                      {Array.from({ length: offsetFromMonday }, (_, index) => <span key={`empty-${index}`} aria-hidden="true" />)}
                      {Array.from({ length: dayCount }, (_, index) => {
                        const day = index + 1;
                        const date = calendarDateKey(year, month, day);
                        const weekday = (offsetFromMonday + index) % 7;
                        return <button key={date} type="button" className={`${weekday > 4 ? "is-weekend" : ""}${draftDate === date ? " is-selected" : ""}`} aria-pressed={draftDate === date} aria-label={`${day} ${monthName} ${year}`} onClick={() => setDraftDate(date)}>{day}</button>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="event-date-time-picker__wheels" aria-label="Время в 24-часовом формате">
              {(["hour", "minute"] as const).map((part) => {
                const selected = Number(part === "hour" ? draftTime.slice(0, 2) : draftTime.slice(3, 5));
                const total = part === "hour" ? 24 : 60;
                const nodeRef = part === "hour" ? hourRef : minuteRef;
                return (
                  <div key={part} className="event-date-time-picker__wheel-wrap">
                    <span className="event-date-time-picker__wheel-label">{part === "hour" ? "Часы" : "Минуты"}</span>
                    <div ref={nodeRef} className="event-date-time-picker__wheel" role="listbox" aria-label={part === "hour" ? "Часы" : "Минуты"} aria-activedescendant={`${part}-${selected}`} tabIndex={0} onKeyDown={(event) => handleTimeKeys(event, part)} onScroll={(event) => scrollTimeColumn(part, event.currentTarget)}>
                      {Array.from({ length: total }, (_, value) => <button key={value} id={`${part}-${value}`} type="button" role="option" aria-selected={selected === value} className={selected === value ? "is-selected" : ""} style={{ "--time-distance": Math.abs(selected - value) } as CSSProperties} onClick={() => { setTime(part, value); nodeRef.current?.scrollTo({ top: value * TIME_ROW_HEIGHT, behavior: "smooth" }); }}>{String(value).padStart(2, "0")}</button>)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="event-date-time-picker__actions">
            <button type="button" className="event-date-time-picker__cancel" onClick={() => setOpen(false)}>Отмена</button>
            <button type="button" className="event-date-time-picker__confirm" disabled={!draftDate} onClick={() => { onChange(`${draftDate}T${draftTime}`); setOpen(false); }}>Готово</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
