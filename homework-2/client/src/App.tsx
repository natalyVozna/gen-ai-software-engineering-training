import { useCallback, useEffect, useRef, useState } from 'react';
import { listTickets } from './api';
import { Filters } from './components/Filters';
import { ImportForm } from './components/ImportForm';
import { TicketForm } from './components/TicketForm';
import { TicketList } from './components/TicketList';
import { TicketScreen } from './components/TicketScreen';
import { Toast, type Notice } from './components/Toast';
import { links, navigate, useFilters, useRoute } from './route';
import { useResource } from './useResource';

export function App() {
  const route = useRoute();
  const filters = useFilters();
  const loadList = useCallback(
    (signal: AbortSignal) => listTickets(filters, signal),
    [filters],
  );
  const list = useResource(loadList);
  const [notice, setNotice] = useState<Notice>();
  const dismissNotice = useCallback(() => setNotice(undefined), []);
  const pane = useRef<HTMLElement>(null);
  const selectedId = 'id' in route ? route.id : undefined;

  useEffect(() => {
    pane.current?.scrollTo(0, 0);
    if (route.screen !== 'list') window.scrollTo(0, 0);
  }, [route]);

  function showChange(message: string) {
    setNotice({ text: message });
    list.reload();
  }

  function renderScreen() {
    switch (route.screen) {
      case 'new':
        return (
          <TicketForm
            onSaved={(ticket, message, isCurrent) => {
              showChange(message);
              if (isCurrent) navigate(links.ticket(ticket.id));
            }}
          />
        );
      case 'import':
        return <ImportForm onImported={showChange} />;
      case 'ticket':
      case 'edit':
        return (
          <TicketScreen
            key={route.id}
            id={route.id}
            isEditing={route.screen === 'edit'}
            onChanged={showChange}
          />
        );
      case 'list':
        return (
          <p className="placeholder">
            Select a ticket to see its details and classification.
          </p>
        );
    }
  }

  return (
    <div className="app" data-view={route.screen === 'list' ? 'list' : 'pane'}>
      <a className="skip-link" href="#content" onClick={skipToContent}>
        Skip to content
      </a>
      <header className="topbar">
        <h1>
          <a href={links.list}>Support desk</a>
        </h1>
        <nav aria-label="Ticket actions">
          <a
            className="button"
            href={links.import}
            aria-current={route.screen === 'import' ? 'page' : undefined}
          >
            Import
          </a>
          <a
            className="button primary"
            href={links.new}
            aria-current={route.screen === 'new' ? 'page' : undefined}
          >
            New ticket
          </a>
        </nav>
      </header>
      <main className="workspace" id="content" tabIndex={-1}>
        <section className="queue" aria-label="Ticket list">
          <Filters filters={filters} />
          <TicketList
            tickets={list.data}
            error={list.error}
            filters={filters}
            selectedId={selectedId}
            onRetry={list.reload}
          />
        </section>
        <section className="pane" aria-label="Ticket workspace" ref={pane}>
          {route.screen !== 'list' && (
            <a className="back" href={links.list}>
              Back to tickets
            </a>
          )}
          {renderScreen()}
        </section>
      </main>
      <Toast notice={notice} onDismiss={dismissNotice} />
    </div>
  );
}

// A plain anchor would replace the hash, which holds the current screen.
function skipToContent(event: { preventDefault: () => void }) {
  event.preventDefault();
  document.getElementById('content')?.focus();
}
