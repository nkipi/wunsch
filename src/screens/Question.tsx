import { useId, useLayoutEffect, useRef, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { ReactNode } from 'react';
import { BackLink, Icon, SaveButton, SaveError } from '../ui';

/**
 * One question on a page of its own, for adding a wish or a group. (#12)
 *
 * The question is the page title and the field's label at once. The field has
 * no border; while it has focus (always, on these pages) a yellow glow around
 * the screen edge is its focus indicator. The field takes focus as soon as the
 * step appears: opened with `goNow`, or a step changed with `flushSync`, that
 * still happens during the tap, so phones open the keyboard as well.
 */
export function Question({
  stepKey,
  back,
  progress,
  question,
  questionText,
  multiline = false,
  wrap = false,
  inputMode,
  enterKeyHint,
  placeholder,
  value,
  onChange,
  error,
  note,
  button,
  buttonIcon,
  iconAfter = false,
  busy = false,
  busyLabel = '',
  failed = false,
  onSubmit,
}: {
  /** Changes with the step, so the field takes focus again. */
  stepKey: string | number;
  /** Where the back link goes: a route, or the previous step. */
  back: { to: string; label: string } | { onClick: () => void; label: string };
  /** Where this step is in a longer flow: `total` dots, `step` of them filled. */
  progress?: { step: number; total: number; label: string };
  question: ReactNode;
  /**
   * The whole question as plain text, when `question` holds a control of its own
   * (the wish name's expand button). The title is then not a <label>, so a tap
   * on that control can't land in the field, and the field takes this as its name.
   */
  questionText?: string;
  /** Several lines, and Shift+Enter starts a new one (the details). */
  multiline?: boolean;
  /** Wraps onto more lines as it grows, but stays one line of text: no line breaks (the wish name). */
  wrap?: boolean;
  inputMode?: 'text' | 'url';
  enterKeyHint: 'next' | 'done';
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  /** Shown under the field when it is filled in wrong, e.g. left empty. */
  error?: string | null;
  /** A quiet line under the field. */
  note?: string;
  button: string;
  buttonIcon: string;
  /** Forward arrows go after the word, like "Make my wish list". */
  iconAfter?: boolean;
  busy?: boolean;
  busyLabel?: string;
  failed?: boolean;
  onSubmit: () => void;
}) {
  const id = useId();
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  // Synchronously after the step renders, so it still counts as part of the tap.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.focus();
    // Coming back to a step: the caret goes after what was typed.
    el.setSelectionRange?.(el.value.length, el.value.length);
  }, [stepKey]);

  // A text area grows with what is typed, so the whole text is always in view.
  const textArea = multiline || wrap;
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || !textArea) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value, stepKey, textArea]);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }

  // Enter does what the button does; in the details, Shift+Enter still starts a new line.
  function onKeyDown(e: KeyboardEvent) {
    if (textArea && e.key === 'Enter' && (wrap || !e.shiftKey) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmit();
    }
  }

  // Tapping anywhere on the empty page puts focus back in the field.
  function onPageClick(e: MouseEvent) {
    if (!(e.target as Element).closest('a, button, input, textarea, label')) field.current?.focus();
  }

  const fieldProps = {
    id: `${id}-field`,
    ref: field,
    className: 'input-bare',
    placeholder,
    value,
    enterKeyHint,
    autoComplete: 'off',
    'aria-label': questionText,
    'aria-invalid': !!error,
    'aria-describedby': error ? `${id}-error` : undefined,
    // A name stays one line of text, even when a line break is pasted in.
    onChange: (e: { target: { value: string } }) => onChange(wrap ? e.target.value.replace(/\r?\n/g, ' ') : e.target.value),
    onKeyDown,
  };

  return (
    <main className="page question-page" onClick={onPageClick}>
      <div className="edge-glow" aria-hidden="true" />
      {/* Back on the left; on the same line, on the right, where this step is. */}
      <div className="question-top">
        {'to' in back ? (
          <BackLink to={back.to} label={back.label} />
        ) : (
          <button type="button" className="back back-button" onClick={back.onClick}>
            <Icon name="arrowLeft" /> {back.label}
          </button>
        )}
        {progress && (
          <p className="step-dots">
            {Array.from({ length: progress.total }, (_, i) => (
              <span key={i} className={i < progress.step ? 'step-dot step-dot-done' : 'step-dot'} aria-hidden="true" />
            ))}
            {/* The dots on screen; screen readers hear "Step 2 of 3". */}
            <span className="sr-only">{progress.label}</span>
          </p>
        )}
      </div>
      <form className="question-form" onSubmit={submit} noValidate>
        {/* Screen readers hear it as the field's name either way. */}
        <h1>{questionText ? question : <label htmlFor={`${id}-field`}>{question}</label>}</h1>
        {textArea ? (
          <textarea {...fieldProps} rows={wrap ? 1 : 2} />
        ) : (
          <input {...fieldProps} type={inputMode === 'url' ? 'url' : 'text'} inputMode={inputMode} />
        )}
        {error && (
          <p className="error" id={`${id}-error`}>
            {error}
          </p>
        )}
        {note && <p className="question-note">{note}</p>}
        {failed && <SaveError />}
        <SaveButton type="submit" busy={busy} busyLabel={busyLabel}>
          {iconAfter ? (
            <>
              {button} <Icon name={buttonIcon} />
            </>
          ) : (
            <>
              <Icon name={buttonIcon} /> {button}
            </>
          )}
        </SaveButton>
      </form>
    </main>
  );
}
