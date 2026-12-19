import type {
  AboutContent,
  AdminOverviewData,
  AnnouncementItem,
  CollaboratorInquiry,
  CollaboratorItem,
  ContactMessage,
  EventItem,
  HomepageContent,
  MediaItem,
  MemberUser,
  PublicUniverseData,
  SessionUser,
  SpeakerItem,
  TeamMemberItem,
} from "../types/universe";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: isFormData
      ? init?.headers
      : {
          "Content-Type": "application/json",
          ...(init?.headers || {}),
        },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const api = {
  // Public
  getUniverse: () => request<PublicUniverseData>("/api/universe"),
  submitContact: (payload: { name: string; email: string; subject: string; message: string }) =>
    request<{ ok: boolean; id: string }>("/api/contact", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitCollaboratorInquiry: (payload: {
    organization: string;
    contactName: string;
    email: string;
    type: CollaboratorInquiry["type"];
    message: string;
  }) =>
    request<{ ok: boolean; id: string }>("/api/collaborators/inquiries", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Student / Community User Auth
  getMemberSession: () =>
    request<{ authenticated: boolean; user: MemberUser | null }>("/api/users/me"),
  registerMember: (payload: {
    name: string;
    email: string;
    department: string;
    year: string;
    password: string;
  }) =>
    request<{ authenticated: boolean; user: MemberUser }>("/api/users/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  loginMember: (email: string, password: string) =>
    request<{ authenticated: boolean; user: MemberUser }>("/api/users/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logoutMember: () => request<{ ok: boolean }>("/api/users/logout", { method: "POST" }),
  toggleEventRsvp: (eventId: string) =>
    request<{ ok: boolean; user: MemberUser }>(`/api/users/rsvp/${eventId}`, {
      method: "POST",
    }),

  // Admin Auth
  getAuthStatus: () => request<{ authProvider: string; configured: boolean }>("/api/auth/status"),
  getSession: () => request<{ authenticated: boolean; user: SessionUser | null }>("/api/auth/me"),
  quickLoginAdmin: () =>
    request<{ authenticated: boolean; user: SessionUser }>("/api/auth/quick-login", {
      method: "POST",
    }),
  loginLocal: (email: string, password: string) =>
    request<{ authenticated: boolean; user: SessionUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  loginCognito: (idToken: string) =>
    request<{ authenticated: boolean; user: SessionUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ idToken }),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  // Admin Overview & Content
  getAdminOverview: () => request<AdminOverviewData>("/api/admin/overview"),
  updateHomepage: (payload: HomepageContent) =>
    request<HomepageContent>("/api/admin/homepage", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateAbout: (payload: AboutContent) =>
    request<AboutContent>("/api/admin/about", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Events CRUD
  createEvent: (payload: Omit<EventItem, "id">) =>
    request<EventItem>("/api/admin/events", { method: "POST", body: JSON.stringify(payload) }),
  updateEvent: (id: string, payload: Partial<EventItem>) =>
    request<EventItem>(`/api/admin/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteEvent: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/events/${id}`, { method: "DELETE" }),

  // Announcements CRUD
  createAnnouncement: (payload: Omit<AnnouncementItem, "id">) =>
    request<AnnouncementItem>("/api/admin/announcements", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAnnouncement: (id: string, payload: Partial<AnnouncementItem>) =>
    request<AnnouncementItem>(`/api/admin/announcements/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteAnnouncement: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/announcements/${id}`, { method: "DELETE" }),

  // Speakers CRUD
  createSpeaker: (payload: Omit<SpeakerItem, "id">) =>
    request<SpeakerItem>("/api/admin/speakers", { method: "POST", body: JSON.stringify(payload) }),
  updateSpeaker: (id: string, payload: Partial<SpeakerItem>) =>
    request<SpeakerItem>(`/api/admin/speakers/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteSpeaker: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/speakers/${id}`, { method: "DELETE" }),

  // Team CRUD (Faculty, Members, Community)
  createTeamMember: (payload: Omit<TeamMemberItem, "id">) =>
    request<TeamMemberItem>("/api/admin/team", { method: "POST", body: JSON.stringify(payload) }),
  updateTeamMember: (id: string, payload: Partial<TeamMemberItem>) =>
    request<TeamMemberItem>(`/api/admin/team/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteTeamMember: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/team/${id}`, { method: "DELETE" }),

  // Collaborators CRUD & Inquiries
  createCollaborator: (payload: Omit<CollaboratorItem, "id">) =>
    request<CollaboratorItem>("/api/admin/collaborators", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCollaborator: (id: string, payload: Partial<CollaboratorItem>) =>
    request<CollaboratorItem>(`/api/admin/collaborators/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCollaborator: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/collaborators/${id}`, { method: "DELETE" }),

  updateInquiryStatus: (id: string, status: CollaboratorInquiry["status"]) =>
    request<CollaboratorInquiry>(`/api/admin/inquiries/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  deleteInquiry: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/inquiries/${id}`, { method: "DELETE" }),

  // Contact Messages
  updateContactStatus: (id: string, status: ContactMessage["status"]) =>
    request<ContactMessage>(`/api/admin/contacts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  deleteContact: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/contacts/${id}`, { method: "DELETE" }),

  // Media
  uploadMedia: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<MediaItem>("/api/admin/media", { method: "POST", body: fd });
  },
  deleteMedia: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/media/${id}`, { method: "DELETE" }),
};
