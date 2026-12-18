import { lazy, Suspense, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { routeFor } from './routes';
import './styles.css';

const pages = import.meta.glob<{ default: ComponentType<{ id?: string }> }>('./pages/*.tsx');
const route = routeFor(location.pathname);
const load = route && pages[`./pages/${route.page}.tsx`];
const Page = load ? lazy(load) : null;

createRoot(document.getElementById('root')!).render(
  Page ? <Suspense fallback={null}><Page id={route?.id} /></Suspense> : <App />,
);
