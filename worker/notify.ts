import { EmailMessage } from "cloudflare:email";
import { createMimeMessage } from "mimetext";
import { displayName, type Comment } from "../src/shared/comments";
import siteData from "../site-data.json";
import type { Env } from "./env";

/** The plain-text email body for a new comment. */
export const notificationText = (comment: Comment, origin: string): string =>
  [
    `${displayName(comment)} ${comment.replyTo ? `replied to comment #${comment.replyTo}` : "commented"} on ${origin}${comment.article}`,
    "",
    comment.content,
    "",
    `Review it at ${origin}/admin/comments/`,
  ].join("\n");

const { notificationSender: from, email: to } = siteData;

/** Emails the site owner (site-data.json's email) about a new comment. Failures are logged, never thrown. */
export const notifyNewComment = async (env: Env, comment: Comment, origin: string): Promise<void> => {
  try {
    const message = createMimeMessage();
    message.setSender({ name: "QuitUSM Comments", addr: from });
    message.setRecipient(to);
    message.setSubject(`New comment on ${comment.article}`);
    message.addMessage({ contentType: "text/plain", data: notificationText(comment, origin) });
    await env.NOTIFY.send(new EmailMessage(from, to, message.asRaw()));
  } catch (error) {
    console.error("Comment notification failed", error);
  }
};
