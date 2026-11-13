export async function api<T = any>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed");
  return result;
}
export type Group = {
  id: string;
  name: string;
  avatar?: string;
  allowed?: boolean;
  preview?: string | null;
  updated?: number | null;
};
export type Message = {
  id: string;
  sender: string;
  senderName?: string;
  senderAvatar?: string;
  body: string;
  timestamp: number;
  outgoing: number;
  expires: number | null;
  photos?: { id: string; url: string; width: number; height: number }[];
};
