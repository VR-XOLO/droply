import { ERROR_CODES } from '@droply/shared';
import { Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChooseFiles, suggestChoice } from '@/features/ai/ChooseFiles';
import { EMPTY_DESCRIPTION, isEmptyDescription } from '@/features/ai/description';
import { readableByAi } from '@/features/ai/file-kinds';
import { ReviewSuggestions } from '@/features/ai/ReviewSuggestions';
import { CLIENT_ERRORS } from '@/lib/api';

const PROBLEMS = {
  [ERROR_CODES.aiLimitReached]:
    'AI has reached its limit for today. Try again tomorrow. Your link still works.',
  [ERROR_CODES.rateLimited]:
    'There were a lot of requests from your network. Wait a few minutes, then try again.',
  [ERROR_CODES.aiBusy]: 'AI is busy right now. Try again in a minute.',
  [ERROR_CODES.aiUnavailable]: 'AI is switched off right now. Your link still works.',
  [ERROR_CODES.aiFailed]: 'Gemini couldn’t describe these files. Try again, or pick other files.',
  [CLIENT_ERRORS.fileUnreadable]:
    'One of these files couldn’t be read. It may have been moved or changed since you picked it.',
  [CLIENT_ERRORS.unreachable]: 'We couldn’t reach Droply’s server. Try again.',
};
const OTHER_PROBLEM = 'That didn’t work. Try again. Your link still works.';

const HEADINGS = {
  offer: 'Describe your files',
  choose: 'Choose what Google may read',
  sending: 'Reading your files',
  review: 'Check the suggestions',
  saved: 'Your description is ready',
};

/** Optional AI description. Nothing leaves the browser until the sender chooses files and sends. */
export function AiPanel({ controller, files, warnings }) {
  const readable = useMemo(() => readableByAi(files), [files]);
  const [step, setStep] = useState('offer');
  const [chosenIds, setChosenIds] = useState(null); // null until the sender opts in
  const [problem, setProblem] = useState(null);
  const [suggestions, setSuggestions] = useState(null); // { files, answer }
  const [saved, setSaved] = useState(EMPTY_DESCRIPTION);
  const [saving, setSaving] = useState(false);
  const request = useRef(null);
  const heading = useRef(null);
  const moved = useRef(false);

  useEffect(() => () => request.current?.abort(), []);

  // The button that was pressed is gone, so keyboard and screen reader users start here.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  if (readable.length === 0) return null;

  function goTo(next, message = null) {
    moved.current = true;
    setProblem(message);
    setStep(next);
  }

  function start() {
    setChosenIds((previous) => previous ?? suggestChoice(readable, warnings));
    goTo('choose');
  }

  async function send(chosen) {
    const current = new AbortController();
    request.current = current;
    goTo('sending');
    try {
      const answer = await controller.suggest(chosen, current.signal);
      if (current.signal.aborted) return;
      setSuggestions({ files: chosen, answer });
      goTo('review');
    } catch (error) {
      if (!current.signal.aborted) goTo('choose', PROBLEMS[error.code] ?? OTHER_PROBLEM);
    }
  }

  async function save(description) {
    setSaving(true);
    try {
      await controller.describe(description);
      setSaved(description);
      goTo(isEmptyDescription(description) ? 'offer' : 'saved');
    } catch (error) {
      setProblem(PROBLEMS[error.code] ?? OTHER_PROBLEM);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-10">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">
        {HEADINGS[step]}
      </h2>
      <p role="alert" className="mt-2 font-semibold empty:hidden">
        {problem}
      </p>
      {step === 'offer' && (
        <>
          <p className="mt-2 max-w-[60ch] text-muted-foreground">
            Google Gemini can suggest a title, a summary, tags and clearer file names. You check
            them before anyone else sees them.
          </p>
          <Button variant="outline" className="mt-4" onClick={start}>
            <Sparkles /> Suggest with AI
          </Button>
        </>
      )}
      {step === 'choose' && (
        <ChooseFiles
          files={readable}
          warnings={warnings}
          chosenIds={chosenIds}
          onChoose={setChosenIds}
          onSend={send}
          onCancel={() => goTo(isEmptyDescription(saved) ? 'offer' : 'saved')}
        />
      )}
      {step === 'sending' && (
        <>
          <p role="status" className="mt-2 text-muted-foreground">
            Gemini is reading your files. This can take up to a minute, and your link works
            meanwhile.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              request.current.abort();
              goTo('choose');
            }}
          >
            Cancel
          </Button>
        </>
      )}
      {step === 'review' && (
        <ReviewSuggestions
          {...suggestions}
          saving={saving}
          onSave={save}
          onDiscard={() => goTo(isEmptyDescription(saved) ? 'offer' : 'saved')}
        />
      )}
      {step === 'saved' && (
        <>
          <p className="mt-2 max-w-[60ch] text-muted-foreground">
            Everyone with the link now sees{' '}
            {saved.title ? <strong className="text-foreground">{saved.title}</strong> : 'it'} above
            the files.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => goTo('choose')}>
              Ask again
            </Button>
            <Button variant="outline" disabled={saving} onClick={() => save(EMPTY_DESCRIPTION)}>
              Remove description
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
