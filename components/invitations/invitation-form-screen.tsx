"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { EventDateTimePicker } from "@/components/invitations/event-date-time-picker";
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
import { DemoNotice, StatusPanel } from "./page-ui";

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
  const [values, setValues] = useState<InvitationFormValues>(() =>
    edit ? emptyValues : { ...emptyValues, maxParticipants: "1" },
  );
  const [errors, setErrors] = useState<InvitationFieldErrors>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) {
      if (demo === "validation") setErrors(validateInvitationForm(emptyValues));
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

  function changeEventAt(value: string) {
    changeField("eventAt", value);
  }

  function changeParticipantCount(delta: number) {
    const currentCount = Number(values.maxParticipants) || 1;
    changeField("maxParticipants", String(Math.max(1, currentCount + delta)));
  }

  async function save(status: InvitationStatus) {
    const nextErrors = validateInvitationForm(values);
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    if (demo) {
      if (demo === "server-error") setMessage("Демонстрационная серверная ошибка. Данные не отправлялись.");
      else if (demo === "validation") setErrors(validateInvitationForm(emptyValues));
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
    return <StatusPanel title="Приглашение сохранено" variant="success">Демонстрационное состояние: запись не создавалась и данные не отправлялись.</StatusPanel>;
  }
  if (demo === "empty") {
    return <StatusPanel title="Новая форма приглашения">Поля пока не заполнены. В демонстрационном режиме данные не сохраняются.</StatusPanel>;
  }
  if (loadState === "unauthorized") {
    return <StatusPanel title="Приглашение недоступно" variant="error">Редактировать можно только собственное приглашение.</StatusPanel>;
  }

  const isDraft = invitation?.status === "draft";
  const serverErrorDemo = demo === "server-error";
  const formId = "invitation-form";

  return (
    <section className="radar-create">
      <header className="radar-create__hero">
        <nav className="radar-create__topbar" aria-label={edit ? "Редактирование мероприятия" : "Создание мероприятия"}>
          <Link className="radar-create__back" href={edit && id ? `/invitations/${encodeURIComponent(id)}` : "/"} aria-label="Назад">
            <Image src="/invitations/back.svg" width={19} height={25} alt="" aria-hidden="true" />
          </Link>
          <h1 className="type-heading radar-create__title">{edit ? "Редактировать мероприятие" : "Создать мероприятие"}</h1>
          <span aria-hidden="true" />
        </nav>
        <button className="radar-create__photo" type="button" disabled aria-label="Добавить фото — загрузка пока недоступна">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H14M4 18.5V6M4 18.5A1.5 1.5 0 0 0 5.5 20H18" /><path d="M8 16l3.2-3.2a1.1 1.1 0 0 1 1.6 0l1.2 1.2 1.3-1.3a1.1 1.1 0 0 1 1.6 0l2.1 2.1" /><path d="M18.5 4v7M15 7.5h7" /><circle cx="8" cy="8.5" r="1.2" /></svg>
        </button>
      </header>
      {demo ? <DemoNotice /> : null}
      {message ? <p className="radar-inline-message radar-inline-message--error" role="alert">{keepRussianShortWordsTogether(message)}</p> : null}

      <form id={formId} className="radar-form radar-create__form" onSubmit={submit} noValidate>
        <div className="radar-create__field">
          <label htmlFor="event-title">Название мероприятия *</label>
          <input id="event-title" name="title" autoComplete="off" placeholder="Например, волейбол в парке" value={values.title} onChange={(event) => changeField("title", event.target.value)} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "event-title-error" : undefined} />
          {errors.title ? <p id="event-title-error" className="radar-form__error">{errors.title}</p> : null}
        </div>
        <div className="radar-create__field">
          <label htmlFor="event-description">Описание</label>
          <textarea id="event-description" name="description" rows={4} placeholder="Что будем делать? Что важно знать?" value={values.description} onChange={(event) => changeField("description", event.target.value)} />
        </div>
        <div className="radar-create__field">
          <label htmlFor="event-category">Категория *</label>
          <input id="event-category" name="category" autoComplete="off" placeholder="Например, спорт" value={values.category} onChange={(event) => changeField("category", event.target.value)} aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? "event-category-error" : undefined} />
          {errors.category ? <p id="event-category-error" className="radar-form__error">{errors.category}</p> : null}
        </div>
        <div className="radar-create__field">
          <label id="event-date-label">Дата и время *</label>
          <EventDateTimePicker value={values.eventAt} onChange={changeEventAt} invalid={Boolean(errors.eventAt)} errorId={errors.eventAt ? "event-date-error" : undefined} />
          <input type="hidden" name="eventAt" value={values.eventAt} />
          {errors.eventAt ? <p id="event-date-error" className="radar-form__error">{errors.eventAt}</p> : null}
        </div>
        <div className="radar-create__field">
          <label htmlFor="event-location">Место встречи *</label>
          <div className="radar-create__place-mode" role="group" aria-label="Способ указать место встречи">
            <button type="button" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.2" /></svg>Ввести адрес</button>
            <button type="button" disabled title="Поиск на карте пока недоступен"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" /><path d="M9 3v15M15 6v15" /></svg>Найти на карте</button>
          </div>
          <input id="event-location" name="location" autoComplete="street-address" placeholder="Адрес, метро или место встречи" value={values.location} onChange={(event) => changeField("location", event.target.value)} aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? "event-location-error" : undefined} />
          {errors.location ? <p id="event-location-error" className="radar-form__error">{errors.location}</p> : null}
        </div>
        <div className="radar-create__inline-field">
          <label id="event-participants-label">Участники *</label>
          <div className="radar-create__counter" role="group" aria-labelledby="event-participants-label" aria-describedby={errors.maxParticipants ? "event-participants-error" : undefined}>
            <button type="button" aria-label="Уменьшить число участников" onClick={() => changeParticipantCount(-1)}>−</button>
            <span>до {values.maxParticipants || "1"}</span>
            <button type="button" aria-label="Увеличить число участников" onClick={() => changeParticipantCount(1)}>+</button>
          </div>
          <input type="hidden" name="maxParticipants" value={values.maxParticipants} />
          {errors.maxParticipants ? <p id="event-participants-error" className="radar-form__error">{errors.maxParticipants}</p> : null}
        </div>
        <div className="radar-create__inline-field">
          <span>Соорганизаторы</span>
          <button className="radar-create__secondary-button" type="button" disabled title="Добавление соорганизаторов пока недоступно">Добавить</button>
        </div>
        {edit && isDraft ? <div className="radar-create__draft-action"><Button type="button" variant="outline" loading={busy} disabled={Boolean(demo)} onClick={() => void save("published")}>Опубликовать черновик</Button></div> : null}
      </form>
      <div className="radar-create__footer">
        <Button type="submit" form={formId} className="radar-create__publish" loading={busy} disabled={Boolean(demo && demo !== "validation" && !serverErrorDemo)}>
          {edit ? "Сохранить изменения" : "Опубликовать"}
        </Button>
      </div>
      {serverErrorDemo ? <p className="radar-form-panel__hint">Заполните форму и нажмите «{edit ? "Сохранить изменения" : "Опубликовать"}», чтобы увидеть состояние ошибки без запроса к серверу.</p> : null}
    </section>
  );
}
