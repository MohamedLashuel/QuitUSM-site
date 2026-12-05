import { contentError, LIMITS, nameError, type Comment } from "../../shared/comments";
import { CommentsError, postComment } from "./api";
import { element } from "./dom";
import { loadTurnstile, type Turnstile } from "./turnstile";

export type FormOptions = {
  id: string; // Prefix for the form's element ids, unique on the page
  article: string;
  siteKey: string;
  replyTo: number | null;
  onPosted: (comment: Comment) => void;
  onCancel?: () => void; // Shows a Cancel button (reply forms)
};

const SUCCESS = "Your comment has been submitted and will appear once it's approved.";

type Field = { control: HTMLInputElement | HTMLTextAreaElement; error: HTMLElement; validate: (value: string) => string | null };

const errorMessage = (id: string) => element("p", { id, class: "comment-form__error", hidden: true });

/** Shows or clears a field's error. Returns whether the field is valid. */
const checkField = ({ control, error, validate }: Field): boolean => {
  const message = validate(control.value);
  error.textContent = message ?? "";
  error.hidden = !message;
  control.toggleAttribute("aria-invalid", Boolean(message));
  return !message;
};

const counterText = (content: string): string => `${content.trim().length} / ${LIMITS.content}`;

const updateCounter = (counter: HTMLElement, content: string): void => {
  counter.textContent = counterText(content);
  counter.classList.toggle("comment-form__count--over", content.trim().length > LIMITS.content);
};

/** Builds a comment (or reply) form with its own Turnstile widget. */
export const createCommentForm = (options: FormOptions): HTMLFormElement => {
  const { id } = options;
  const nameInput = element("input", { id: `${id}-name`, name: "name", type: "text", autocomplete: "name", "aria-describedby": `${id}-name-error` });
  const contentInput = element("textarea", {
    id: `${id}-content`,
    name: "content",
    rows: "6",
    required: true,
    placeholder: "Share your thoughts...",
    "aria-describedby": `${id}-count ${id}-content-error`,
  });
  const fields: Field[] = [
    { control: nameInput, error: errorMessage(`${id}-name-error`), validate: nameError },
    { control: contentInput, error: errorMessage(`${id}-content-error`), validate: contentError },
  ];
  const counter = element("p", { id: `${id}-count`, class: "comment-form__count" }, [counterText("")]);
  const widget = element("div", { class: "comment-form__turnstile" });
  const submit = element("button", { type: "submit", class: "button" }, [options.replyTo ? "Post reply" : "Post comment"]);
  const cancel = options.onCancel && element("button", { type: "button", class: "button button--secondary" }, ["Cancel"]);
  const status = element("p", { class: "comment-form__status", role: "status" });

  const form = element("form", { class: "comment-form", novalidate: true, "aria-label": options.replyTo ? "Reply" : "Leave a comment" }, [
    element("div", { class: "comment-form__field" }, [
      element("label", { for: nameInput.id }, ["Name ", element("span", { class: "comment-form__optional" }, ["(optional)"])]),
      nameInput,
      fields[0].error,
    ]),
    element("div", { class: "comment-form__field" }, [
      element("label", { for: contentInput.id }, ["Comment"]),
      contentInput,
      counter,
      fields[1].error,
    ]),
    widget,
    element("div", { class: "comment-form__actions" }, cancel ? [submit, cancel] : [submit]),
    status,
  ]);

  let turnstile: Turnstile | null = null;
  let widgetId: string | null = null;
  loadTurnstile()
    .then((loaded) => {
      turnstile = loaded;
      widgetId = loaded.render(widget, { sitekey: options.siteKey });
    })
    .catch(() => (status.textContent = "The spam check couldn't load, so comments can't be posted. A content blocker may be stopping it."));

  contentInput.addEventListener("input", () => updateCounter(counter, contentInput.value));
  // Once a field shows an error, re-check it as the user types so the error clears when fixed
  fields.forEach((field) =>
    field.control.addEventListener("input", () => field.control.hasAttribute("aria-invalid") && checkField(field)),
  );
  cancel?.addEventListener("click", () => options.onCancel?.());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const invalid = fields.filter((field) => !checkField(field));
    if (invalid.length > 0) return invalid[0].control.focus();

    const token = turnstile && widgetId ? turnstile.getResponse(widgetId) : undefined;
    if (!token) {
      status.textContent = "Please complete the spam check first.";
      return;
    }

    submit.disabled = true;
    status.textContent = "Posting…";
    try {
      const comment = await postComment({ article: options.article, name: nameInput.value, content: contentInput.value, replyTo: options.replyTo, token });
      form.reset();
      updateCounter(counter, "");
      status.textContent = SUCCESS;
      options.onPosted(comment);
    } catch (error) {
      status.textContent = error instanceof CommentsError ? error.message : "Something went wrong. Please try again later.";
    } finally {
      submit.disabled = false;
      turnstile!.reset(widgetId!); // tokens are single-use
    }
  });

  return form;
};

/** The comment box of a form, for focusing it when a reply form opens. */
export const formTextarea = (form: HTMLFormElement): HTMLTextAreaElement => form.querySelector("textarea")!;
