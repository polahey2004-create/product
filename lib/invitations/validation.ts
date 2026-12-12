import type { InvitationInput, InvitationStatus } from "./types";

export type InvitationFieldErrors = Partial<
  Record<"title" | "category" | "eventAt" | "location" | "maxParticipants", string>
>;

export interface InvitationFormValues {
  title: string;
  description: string;
  category: string;
  eventAt: string;
  location: string;
  maxParticipants: string;
}

export function validateInvitationForm(
  values: InvitationFormValues,
): InvitationFieldErrors {
  const errors: InvitationFieldErrors = {};
  if (!values.title.trim()) errors.title = "Укажите название мероприятия.";
  if (!values.category.trim()) errors.category = "Укажите категорию.";
  if (!values.location.trim()) errors.location = "Укажите место встречи.";
  if (!values.eventAt || Number.isNaN(Date.parse(values.eventAt))) {
    errors.eventAt = "Укажите корректные дату и время.";
  }

  const participants = Number(values.maxParticipants);
  if (!values.maxParticipants.trim() || !Number.isInteger(participants) || participants < 1) {
    errors.maxParticipants = "Укажите целое число участников больше нуля.";
  }
  return errors;
}

export function toInvitationInput(
  values: InvitationFormValues,
  status: InvitationStatus,
): InvitationInput {
  return {
    title: values.title.trim(),
    description: values.description.trim() || null,
    category: values.category.trim(),
    eventAt: new Date(values.eventAt).toISOString(),
    location: values.location.trim(),
    maxParticipants: Number(values.maxParticipants),
    status,
  };
}

export function invitationValuesFromRecord(record: {
  title: string;
  description: string | null;
  category: string;
  eventAt: string;
  location: string;
  maxParticipants: number;
}): InvitationFormValues {
  const localDate = new Date(record.eventAt);
  const pad = (part: number) => String(part).padStart(2, "0");
  const localValue = `${localDate.getFullYear()}-${pad(localDate.getMonth() + 1)}-${pad(localDate.getDate())}T${pad(localDate.getHours())}:${pad(localDate.getMinutes())}`;
  return {
    title: record.title,
    description: record.description ?? "",
    category: record.category,
    eventAt: localValue,
    location: record.location,
    maxParticipants: String(record.maxParticipants),
  };
}
