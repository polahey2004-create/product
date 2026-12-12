"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  createInvitation,
  getCurrentProfile,
  getInvitation,
  invitationErrorMessage,
  updateInvitation,
} from "@/lib/invitations/repository";
import type { Invitation, InvitationProfile, InvitationStatus } from "@/lib/invitations/types";
import { invitationValuesFromRecord, toInvitationInput, validateInvitationForm, type InvitationFieldErrors, type InvitationFormValues } from "@/lib/invitations/validation";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import { DemoNotice, PageLinks, StatusPanel } from "./page-ui";

type DemoFormState = "loading" | "empty" | "error" | "success" | "validation" | "server-error" | null;
type LoadState = "loading" | "ready" | "error" | "unauthorized";

const emptyValues: InvitationFormValues = {
  title: "",
  description: "",
  category: "",
  eventAt: "",
  location: "",
  maxParticipants: "",
};

function parseDemoState(value: string | string[] | undefined): DemoFormState {
  if (typeof value !== "string") return null;
  return ["loading", "empty", "error", "success", "validation", "server-error"].includes(value)
    ? value as Exclude<DemoFormState, null>
    : null;
}

export function InvitationFormScreen({
  id,
  edit = false,
  demoValue,
}: {
  id?: string;
  edit?: boolean;
  demoValue?: string | string[];
}) {
  const router = useRouter();
  const demo = parseDemoState(demoValue);
  const [loadState, setLoadState] = useState<LoadState>(demo ? "ready" : "loading");
  const [profile, setProfile] = useState<InvitationProfile | null>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [values, setValues] = useState<InvitationFormValues>(emptyValues);
  const [errors, setErrors] = useState<InvitationFieldErrors>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) {
      if (demo === "validation") {
        setErrors(validateInvitationForm(emptyValues));
      }
      return;
    }
    let active = true;
    async function load() {
      try {
        const currentProfile = await getCurrentProfile();
        if (!active) return;
        if (!currentProfile) {
          router.replace("/login");
          return;
        }
        setProfile(currentProfile);
        if (edit && id) {
          const result = await getInvitation(id);
          if (!active) return;
          if (!result.invitation || !result.invitation.isMine) {
            setLoadState("unauthorized");
            return;
          }
          setInvitation(result.invitation);
          setValues(invitationValuesFromRecord(result.invitation));
        }
        setLoadState("ready");
      } catch {
        if (active) setLoadState("error");
      }
    }
    void load();
    return () => { active = false; };
  }, [demo, edit, id, router]);

  function changeField(name: keyof InvitationFormValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setMessage("");
  }

  async function save(status: InvitationStatus) {
    const nextErrors = validateInvitationForm(values);
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    if (demo) {
      if (demo === "server-error") {
        setMessage("Демонстрационная серверная ошибка. Данные не отправлялись.");
      } else if (demo === "validation") {
        setErrors(validateInvitationForm(emptyValues));
      }
      return;
    }
    if (!profile) {
      router.replace("/login");
      return;
    }

    setBusy(true);
    try {
      const input = toInvitationInput(values, status);
      if (edit && id) {
        await updateInvitation(id, input);
        router.push(`/invitations/${encodeURIComponent(id)}?saved=1`);
      } else {
        const newId = await createInvitation(input);
        router.push(`/invitations/${encodeURIComponent(newId)}?saved=1`);
      }
    } catch (error) {
      setMessage(invitationErrorMessage(error, "Не удалось сохранить приглашение. Проверьте данные и попробуйте ещё раз."));
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(invitation?.status ?? "published");
  }

  if (demo === "loading" || loadState === "loading") {
    return <StatusPanel title="Загружаем форму">Подождите, загружаем страницу приглашения.</StatusPanel>;
  }
  if (demo === "error" || loadState === "error") {
    return <StatusPanel title="Не удалось загрузить форму" variant="error" action={<Button type="button" onClick={() => window.location.reload()}>Попробовать снова</Button>}>Проверьте подключение и повторите попытку.</StatusPanel>;
  }
  if (demo === "success") {
    return (
      <StatusPanel title="Приглашение сохранено" variant="success">
        Демонстрационное состояние: запись не создавалась и данные не отправлялись.
      </StatusPanel>
    );
  }
  if (demo === "empty") {
    return <StatusPanel title="Новая форма приглашения">Поля пока не заполнены. В демонстрационном режиме данные не сохраняются.</StatusPanel>;
  }
  if (loadState === "unauthorized") {
    return <StatusPanel title="Приглашение недоступно" variant="error">Редактировать можно только собственное приглашение.</StatusPanel>;
  }
  const isDraft = invitation?.status === "draft";
  const serverErrorDemo = demo === "server-error";

  return (
    <section className="radar-form-panel">
      {demo ? <DemoNotice /> : null}
      <h1 className="type-heading text-title">{edit ? "Редактировать приглашение" : "Новое приглашение"}</h1>
      <p className="radar-form-panel__intro">Поля со звёздочкой обязательны. Описание можно не заполнять.</p>
      {message ? <p className="radar-inline-message radar-inline-message--error" role="alert">{keepRussianShortWordsTogether(message)}</p> : null}

      <form className="radar-form" onSubmit={submit} noValidate>
        <div className="radar-form__field">
          <label htmlFor="event-title">Название мероприятия *</label>
          <input id="event-title" name="title" autoComplete="off" value={values.title} onChange={(event) => changeField("title", event.target.value)} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "event-title-error" : undefined} />
          {errors.title ? <p id="event-title-error" className="radar-form__error">{errors.title}</p> : null}
        </div>
        <div className="radar-form__field">
          <label htmlFor="event-category">Категория *</label>
          <input id="event-category" name="category" autoComplete="off" value={values.category} onChange={(event) => changeField("category", event.target.value)} aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? "event-category-error" : undefined} />
          {errors.category ? <p id="event-category-error" className="radar-form__error">{errors.category}</p> : null}
        </div>
        <div className="radar-form__field">
          <label htmlFor="event-date">Дата и время *</label>
          <input id="event-date" name="eventAt" type="datetime-local" value={values.eventAt} onChange={(event) => changeField("eventAt", event.target.value)} aria-invalid={Boolean(errors.eventAt)} aria-describedby={errors.eventAt ? "event-date-error" : undefined} />
          {errors.eventAt ? <p id="event-date-error" className="radar-form__error">{errors.eventAt}</p> : null}
        </div>
        <div className="radar-form__field">
          <label htmlFor="event-location">Место встречи *</label>
          <input id="event-location" name="location" autoComplete="street-address" value={values.location} onChange={(event) => changeField("location", event.target.value)} aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? "event-location-error" : undefined} />
          {errors.location ? <p id="event-location-error" className="radar-form__error">{errors.location}</p> : null}
        </div>
        <div className="radar-form__field">
          <label htmlFor="event-participants">Сколько человек ищете? *</label>
          <input id="event-participants" name="maxParticipants" type="number" min="1" step="1" inputMode="numeric" value={values.maxParticipants} onChange={(event) => changeField("maxParticipants", event.target.value)} aria-invalid={Boolean(errors.maxParticipants)} aria-describedby={errors.maxParticipants ? "event-participants-error" : undefined} />
          {errors.maxParticipants ? <p id="event-participants-error" className="radar-form__error">{errors.maxParticipants}</p> : null}
        </div>
        <div className="radar-form__field">
          <label htmlFor="event-description">Описание</label>
          <textarea id="event-description" name="description" rows={5} value={values.description} onChange={(event) => changeField("description", event.target.value)} />
        </div>
        <div className="radar-form__actions">
          <Button type="submit" loading={busy} disabled={Boolean(demo && demo !== "validation" && !serverErrorDemo)}>
            {isDraft ? "Сохранить черновик" : edit ? "Сохранить" : "Опубликовать"}
          </Button>
          {edit && isDraft ? (
            <Button type="button" variant="outline" loading={busy} disabled={Boolean(demo)} onClick={() => void save("published")}>Опубликовать черновик</Button>
          ) : !edit ? (
            <Button type="button" variant="outline" loading={busy} disabled={Boolean(demo && demo !== "validation" && !serverErrorDemo)} onClick={() => void save("draft")}>Сохранить черновик</Button>
          ) : null}
          <Link className="radar-text-link" href={edit && id ? `/invitations/${encodeURIComponent(id)}` : "/"}>Отмена</Link>
        </div>
      </form>
      {serverErrorDemo ? <p className="radar-form-panel__hint">Заполните форму и нажмите «Опубликовать», чтобы увидеть состояние ошибки без запроса к серверу.</p> : null}
    </section>
  );
}
