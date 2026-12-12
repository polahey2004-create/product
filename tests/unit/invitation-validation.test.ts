import { describe, expect, it } from "vitest";
import {
  invitationValuesFromRecord,
  toInvitationInput,
  validateInvitationForm,
  type InvitationFormValues,
} from "@/lib/invitations/validation";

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

  it("converts the event date to ISO and trims only submitted values", () => {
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
    expect(Number.isNaN(Date.parse(input.eventAt))).toBe(false);
  });

  it("prepares an existing invitation for editing in local time", () => {
    const values = invitationValuesFromRecord({
      title: "Тестовая встреча",
      description: null,
      category: "Тест",
      eventAt: "2027-01-15T18:30:00.000Z",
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
    expect(Date.parse(values.eventAt)).toBe(Date.parse("2027-01-15T18:30:00.000Z"));
  });
});
