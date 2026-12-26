import { Suspense, lazy, useEffect, useRef, useSyncExternalStore } from 'react';
import { type BaseLocationHook, Link, Route, Router, Switch, useLocation } from 'wouter';
import { CatalogueProvider, DEMO, LangProvider, useCatalogue, useLang } from './lib.tsx';
import { Home } from './pages/home.tsx';
import { Receive } from './pages/receive.tsx';
import { Send } from './pages/send.tsx';
import { Track } from './pages/track.tsx';
import { Loading } from './ui.tsx';

/** Sending and receiving load at once. Everything else is fetched when it is first opened. */
const Biz = lazy(() => import('./pages/biz.tsx').then((m) => ({ default: m.Biz }))), BizBatch = lazy(() => import('./pages/biz.tsx').then((m) => ({ default: m.BizBatch })));
const NewPot = lazy(() => import('./pages/qattah.tsx').then((m) => ({ default: m.NewPot }))), PotPage = lazy(() => import('./pages/qattah.tsx').then((m) => ({ default: m.PotPage })));
const Mine = lazy(() => import('./pages/mine.tsx').then((m) => ({ default: m.Mine }))), Sandbox = lazy(() => import('./pages/sandbox.tsx').then((m) => ({ default: m.Sandbox })));
const Ops = lazy(() => import('./pages/staff.tsx').then((m) => ({ default: m.Ops }))), StaffLogin = lazy(() => import('./pages/staff.tsx').then((m) => ({ default: m.StaffLogin }))), Till = lazy(() => import('./pages/staff.tsx').then((m) => ({ default: m.Till })));

/** The demo is a single file, so its pages live after the #. */
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
const useHash: BaseLocationHook = () => [useSyncExternalStore(subscribe, () => location.hash.slice(1) || '/'), (to: string) => { location.hash = to; }];
(useHash as { hrefs?: (h: string) => string }).hrefs = (h) => `#${h}`;

function Shell() {
  const { l, lang, setLang } = useLang(), { sandbox } = useCatalogue();
  const [path] = useLocation(), main = useRef<HTMLElement>(null), first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    scrollTo(0, 0); main.current?.focus({ preventScroll: true });
  }, [path]);
  const received = path.startsWith('/g/');
  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>{l('تجاوز إلى المحتوى', 'Skip to content')}</a>
      {sandbox && <aside className="sandbox-bar" aria-label={l('تنبيه', 'Notice')}>{l('نسخة تجريبية: المتاجر من خيالنا ولا يُسحب مال.', 'Sandbox: shops are invented and no money moves.')} <Link href="/sandbox">{l('الرسائل والوقت', 'Messages and clock')}</Link></aside>}
      <header className={`top ${path === '/' ? 'top-on-ink' : ''}`}>
        <Link href="/" className="brand">{l('أفالان', 'Avalan')}</Link>
        {!received && <nav aria-label={l('الرئيسية', 'Main')}>
          <Link href="/send">{l('أرسل هدية', 'Send a gift')}</Link>
          <Link href="/qattah">{l('قطّة', 'Qattah')}</Link>
          <Link href="/mine">{l('هداياي', 'My gifts')}</Link>
        </nav>}
        <button type="button" className="lang" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button>
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        <Suspense fallback={<Loading />}><Switch>
          <Route path="/" component={Home} />
          <Route path="/send" component={Send} />
          <Route path="/t/:token">{(p) => <Track key={p.token} token={p.token} />}</Route>
          <Route path="/g/:token">{(p) => <Receive key={p.token} token={p.token} />}</Route>
          <Route path="/qattah" component={NewPot} />
          <Route path="/q/:token">{(p) => <PotPage key={p.token} token={p.token} />}</Route>
          <Route path="/mine" component={Mine} />
          <Route path="/partners" component={StaffLogin} />
          <Route path="/business" component={Biz} />
          <Route path="/business/:id">{(p) => <BizBatch key={p.id} id={p.id} />}</Route>
          <Route path="/till" component={Till} />
          <Route path="/ops" component={Ops} />
          <Route path="/sandbox" component={Sandbox} />
          <Route><section className="page narrow"><h1>{l('لا يوجد شيء هنا', 'Nothing here')}</h1><p>{l('ربما تغيّر الرابط.', 'The link may have changed.')}</p><Link className="btn" href="/">{l('إلى الرئيسية', 'Go home')}</Link></section></Route>
        </Switch></Suspense>
      </main>
      <footer className="foot">
        <span className="brand">{l('أفالان', 'Avalan')}</span>
        <p>{l('ما تدفعه هو ما يصلهم، بلا رسوم. الهدية صالحة سنتين، وما لم يُصرف قبلها ينتهي.', 'What you pay is what they get, with no fees. Gifts are good for two years, and anything unspent by then expires.')}</p>
        <Link href="/partners">{l('دخول الشركات والمتاجر', 'Companies and shops sign in')}</Link>
      </footer>
    </>
  );
}
export const App = () => (
  <Router hook={DEMO ? useHash : undefined}><LangProvider><CatalogueProvider><Shell /></CatalogueProvider></LangProvider></Router>
);
