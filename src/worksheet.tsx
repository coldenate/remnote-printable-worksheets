import { renderWidget, usePlugin, WidgetLocation } from '@remnote/plugin-sdk';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { scan, type Deck, type Selection } from './deck';
import { exceedsTextLimit, printer, worksheet, type Direction, type Mode, type Paper } from './pdf';
import lato from '../assets/Lato-Regular.ttf';
import { browserShaper } from './browser';

const ready = browserShaper(lato).then(shaper => printer(lato, shaper));

function Preview({ deck }: { deck: Deck }) {
  const [mode, setMode] = useState<Mode>('Study sheet');
  const [paper, setPaper] = useState<Paper>('Letter');
  const [direction, setDirection] = useState<Direction>('Forward');
  const sheet = useMemo(() => worksheet(deck.cards, mode, direction), [deck, mode, direction]);
  const [result, setResult] = useState<{ url: string; pages: number } | string>();
  // Revoke the previous download synchronously when the preview changes or closes.
  useLayoutEffect(() => {
    if (!sheet.rows.length) return;
    const controller = new AbortController();
    let url: string | undefined;
    setResult(undefined);
    ready.then(pdf => pdf.generate(sheet, paper, controller.signal)).then(({ data, pages }) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
      setResult({ url, pages });
    }).catch(error => {
      if (!controller.signal.aborted) setResult(error.message || 'Cannot prepare PDF. Try a smaller outline.');
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [sheet, paper]);

  const count = sheet.rows.length;
  const practice = mode === 'Practice test';
  const chooseDirection = practice && deck.cards.some(card => card.twoWay);
  return <>
    <div className="stats">
      <span role="status"><strong>{count} {count === 1 ? 'question' : 'questions'}</strong> from {deck.visited} Rem</span>
      {deck.skipped ? <details>
        <summary>{deck.skipped} skipped</summary>
        <ul>{Array.from(deck.reasons, ([reason, n]) => <li key={reason}>{reason}: {n}</li>)}</ul>
      </details> : <span>0 skipped</span>}
    </div>
    {deck.limit && <p role="alert">Scan stopped at {deck.limit} before layout selection. Select a smaller outline to include the rest.</p>}
    {deck.invalidLinks && <p role="alert">Some outline links were invalid and could not be followed.</p>}
    {!count ? <p>No printable cards. Select an outline with enabled basic text cards and both sides filled in.</p> : <>
      <div className="settings">
        <fieldset><legend>Layout</legend>
          {(['Study sheet', 'Practice test'] as const).map(value => <label key={value}>
            <input type="radio" name="layout" checked={mode === value} onChange={() => { setResult(undefined); setMode(value); }} />
            <span>{value}</span>
          </label>)}
        </fieldset>
        <fieldset><legend>Paper</legend>
          {(['Letter', 'A4'] as const).map(value => <label key={value}>
            <input type="radio" name="paper" checked={paper === value} onChange={() => { setResult(undefined); setPaper(value); }} />
            <span>{value === 'Letter' ? 'US Letter' : value}</span>
          </label>)}
        </fieldset>
      </div>
      {chooseDirection && <fieldset className="direction"><legend>Two-way cards</legend>
        {(['Forward', 'Reverse'] as const).map(value => <label key={value}>
          <input type="radio" name="direction" checked={direction === value} onChange={() => { setResult(undefined); setDirection(value); }} />
          <span>{value} · {value === 'Forward' ? 'front' : 'back'}</span>
        </label>)}
      </fieldset>}
      <p>{chooseDirection ? 'One prompt per two-way card. Other cards keep their enabled direction.'
        : practice ? 'Write your answers on the blank lines.' : 'Each answer appears below its question.'}</p>
      {!exceedsTextLimit(sheet.rows) && <section className="paper" aria-label="Question preview" tabIndex={0}>
        {sheet.rows.map((row, index) => <article key={index}>
          <h2>{index + 1} &nbsp;/&nbsp; Question{row.reverse && ' · Reverse'}</h2>
          <div dir="auto">{row.prompt}</div>
          {row.solution === null ? <div className="lines" aria-hidden="true"/> : <><h3>Answer</h3><div dir="auto">{row.solution}</div></>}
        </article>)}
      </section>}
      <footer>
        <span role="status">{typeof result === 'string' ? result : result ? `${result.pages} ${result.pages === 1 ? 'page' : 'pages'} · ${paper} PDF` : 'Preparing PDF…'}</span>
        {result && typeof result !== 'string' && <a className="save" href={result.url} download={`${practice ? 'practice-test' : 'study-sheet'}${chooseDirection ? '-' + direction.toLowerCase() : ''}-${paper}.pdf`}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M10 2v11m-5-5 5 5 5-5M3 13v4h14v-4" /></svg>
          Download PDF
        </a>}
      </footer>
    </>}
  </>;
}

function Worksheet() {
  const plugin = usePlugin();
  const [deck, setDeck] = useState<Deck>();
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string>();
  const [closing, setClosing] = useState(false);
  const [stop] = useState(() => new AbortController());
  const close = useRef<HTMLButtonElement>(null);
  async function dismiss() {
    if (closing) return;
    stop.abort();
    setDeck(undefined);
    setError(undefined);
    setClosing(true);
    try {
      await plugin.widget.closePopup(true);
    } catch {
      setError('Could not close this window. Try Close again.');
      setClosing(false);
    }
  }
  useEffect(() => {
    close.current?.focus();
    const { signal } = stop;
    async function load() {
      const { contextData } = await plugin.widget.getWidgetContext<WidgetLocation.Popup>();
      const selection: Selection = contextData;
      const pdf = await ready;
      const data = await scan(selection, {
        find: plugin.rem.findOne, plain: plugin.richText.toString, unsupported: pdf.unsupported,
      }, signal, setCount);
      if (!signal.aborted) setDeck(data);
    }
    load().catch(() => {
      if (!signal.aborted) setError('Could not read this outline. Close and reselect the Rem, then try again.');
    });
    return () => stop.abort();
  }, [plugin, stop]);
  return <main className="worksheet" tabIndex={-1} onKeyDown={event => {
    if (event.key === 'Escape') dismiss();
    if (event.key === 'Tab') {
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button,summary,input:checked,[tabindex="0"],a[href]');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.target === event.currentTarget || event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
  }}>
    <header><h1>Printable Flashcard Worksheets</h1>
      <button ref={close} onClick={dismiss}>{deck || error || closing ? 'Close' : 'Cancel'}</button>
    </header>
    {error ? <p role="alert">{error}</p>
      : closing ? <p role="status">Closing…</p>
      : deck ? <Preview deck={deck}/> : <p role="status">Reading outline… {count} Rem</p>}
  </main>;
}

renderWidget(Worksheet);
