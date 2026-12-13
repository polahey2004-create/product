import { AuthApiError, AuthSessionMissingError, type SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { getCurrentProfile, getForumSnapshot } from "@/lib/invitations/repository";

vi.mock("@/lib/supabase/browser", () => ({
  getSupabaseBrowserClient: vi.fn(),
}));

const mockedBrowserClient = vi.mocked(getSupabaseBrowserClient);

function clientWithAuth(getUser: ReturnType<typeof vi.fn>, extra: Record<string, unknown> = {}) {
  return {
    auth: { getUser },
    ...extra,
  } as unknown as SupabaseClient;
}

describe("invitation repository auth and empty feed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("гость без сессии получает null профиль", async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });

    await expect(getCurrentProfile(clientWithAuth(getUser))).resolves.toBeNull();
    expect(getUser).toHaveBeenCalledOnce();
  });

  test("успешная пустая выдача для гостя возвращается как пустой форум", async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });
    const fetchFeed = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetchFeed);
    mockedBrowserClient.mockReturnValue(clientWithAuth(getUser));

    await expect(getForumSnapshot()).resolves.toMatchObject({
      invitations: [],
      joinedIds: [],
      profile: null,
      ownedIds: [],
    });
    expect(fetchFeed).toHaveBeenCalledWith("/api/invitations/feed", { cache: "no-store" });
  });

  test("проверяет авторизованного пользователя через getUser и загружает профиль", async () => {
    const user = { id: "f1c97e2b-7930-4c8f-a262-3d3024c891ac" };
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { id: user.id, username: "local_test_user", avatar_url: null },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const rpc = vi.fn().mockResolvedValue({ data: "user", error: null });
    const supabase = clientWithAuth(getUser, { from, rpc });

    await expect(getCurrentProfile(supabase)).resolves.toEqual({
      id: user.id,
      username: "local_test_user",
      avatarUrl: null,
      role: "user",
    });
    expect(getUser).toHaveBeenCalledOnce();
    expect(from).toHaveBeenCalledWith("profiles");
    expect(rpc).toHaveBeenCalledWith("current_app_role");
  });

  test("не игнорирует настоящую ошибку Auth", async () => {
    const authError = new AuthApiError("Auth service unavailable", 503, "unexpected_failure");
    const getUser = vi.fn().mockResolvedValue({ data: { user: null }, error: authError });

    await expect(getCurrentProfile(clientWithAuth(getUser))).rejects.toThrow("Auth service unavailable");
  });
});
