import { describe, expect, it } from "vitest";
import {
  invitationValuesFromRecord,
  toInvitationInput,
  validateInvitationForm,
  type InvitationFormValues,
} from "@/lib/invitations/validation";
import {
  formatMoscowCompactEventDate,
  formatMoscowEventDateTime,
  instantFromMoscowDateTimeInput,
  moscowDateTimeInputFromInstant,
} from "@/lib/invitations/event-time";
import { getCalendarMonth, shiftCalendarMonth } from "@/lib/invitations/calendar";

const validValues: InvitationFormValues = {
  title: "Тестовая встреча Радара",
  description: "Демо-описание без личных данных.",
  category: "Вымышленная категория",
  eventAt: "2027-01-15T18:30",
  location: "Вымышленная тестовая точка",
  maxParticipants: "3",
};

describe("invitation form validation", () => {
  it("accepts required event details and an optional description", () => {
    expect(validateInvitationForm(validValues)).toEqual({});
    expect(validateInvitationForm({ ...validValues, description: "" })).toEqual({});
  });

  it("requires title, category, event date, location and positive whole participant count", () => {
    expect(validateInvitationForm({ ...validValues, title: "   " }).title).toBeTruthy();
    expect(validateInvitationForm({ ...validValues, category: "" }).category).toBeTruthy();
    expect(validateInvitationForm({ ...validValues, eventAt: "invalid" }).eventAt).toBeTruthy();
    expect(validateInvitationForm({ ...validValues, location: " " }).location).toBeTruthy();
    for (const maxParticipants of ["", "0", "-2", "1.5", "abc"]) {
      expect(validateInvitationForm({ ...validValues, maxParticipants }).maxParticipants).toBeTruthy();
    }
  });

  it("converts Moscow wall-clock time to the same instant regardless of browser timezone", () => {
    const input = toInvitationInput({
      ...validValues,
      title: "  Тестовое событие  ",
      category: "  Тест  ",
      location: "  Тестовая локация  ",
      description: "   ",
    }, "published");
    expect(input).toMatchObject({
      title: "Тестовое событие",
      category: "Тест",
      location: "Тестовая локация",
      description: null,
      maxParticipants: 3,
      status: "published",
    });
    expect(input.eventAt).toBe("2027-01-15T15:30:00.000Z");
  });

  it("prepares existing timestamps in Europe/Moscow and round-trips the saved time", () => {
    const values = invitationValuesFromRecord({
      title: "Тестовая встреча",
      description: null,
      category: "Тест",
      eventAt: "2027-01-15T15:30:00.000Z",
      location: "Тестовая точка",
      maxParticipants: 2,
    });
    expect(values).toMatchObject({
      title: "Тестовая встреча",
      description: "",
      category: "Тест",
      location: "Тестовая точка",
      maxParticipants: "2",
    });
    expect(values.eventAt).toBe("2027-01-15T18:30");
    expect(toInvitationInput(values, "published").eventAt).toBe("2027-01-15T15:30:00.000Z");
  });

  it("keeps cards and assistant on the same Moscow date and time", () => {
    const instant = "2027-01-15T15:30:00.000Z";
    expect(formatMoscowEventDateTime(instant)).toContain("18:30");
    expect(formatMoscowCompactEventDate(instant)).toContain("15 ЯНВ");
    expect(moscowDateTimeInputFromInstant(instant)).toBe("2027-01-15T18:30");
  });

  it("rejects invalid calendar dates and out-of-range time values", () => {
    expect(instantFromMoscowDateTimeInput("2027-02-29T18:30")).toBeNull();
    expect(instantFromMoscowDateTimeInput("2027-01-15T24:00")).toBeNull();
    expect(instantFromMoscowDateTimeInput("2027-01-15T18:60")).toBeNull();
  });

  it("builds month grids with correct leap days and Monday-first offsets", () => {
    expect(getCalendarMonth("2024-02")).toMatchObject({ dayCount: 29, offsetFromMonday: 3 });
    expect(getCalendarMonth("2027-02")).toMatchObject({ dayCount: 28, offsetFromMonday: 0 });
    expect(getCalendarMonth("2026-10")).toMatchObject({ dayCount: 31, offsetFromMonday: 3 });
  });

  it("moves calendar months across year boundaries", () => {
    expect(shiftCalendarMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftCalendarMonth("2027-01", -1)).toBe("2026-12");
  });
});
