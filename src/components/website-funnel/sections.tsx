import type { Cx } from "./classes";
import { Ico } from "./icons";

/** Sections both website pages draw the same way, in each page's own CSS module. */

type ShowcaseCopy = { project: string; private: string; status: string; clientMessage: string; teamMessage: string; proposalTitle: string; proposalSub: string; updateTitle: string; updateBody: string };
type FaqCopy = { eyebrow: string; title: string; titleBr: string; body: string; contact: string; items: { q: string; a: string }[] };

/** The sample conversation beside "Not another website builder" (a drawing, not data). */
export function ShowChat({ t, cx: c }: { t: ShowcaseCopy; cx: Cx }) {
  return (
    <div className={c("showchat")}>
      <div className={c("spread")}>
        <div className={c("row")}>
          <span className={c("avatar team")}>R</span>
          <div>
            <b style={{ fontSize: 13 }}>{t.project}</b>
            <br />
            <small>{t.private}</small>
          </div>
        </div>
        <span className={c("pill green")}>{t.status}</span>
      </div>
      <div className={c("sample")}>
        <span className={c("avatar client")}>A</span>
        <div>
          <b>
            Alex <small>10:02</small>
          </b>
          <p>{t.clientMessage}</p>
        </div>
      </div>
      <div className={c("sample")}>
        <span className={c("avatar team")}>R</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>
            RepGet Studio <small>10:14</small>
          </b>
          <p>{t.teamMessage}</p>
          <div className={c("mini-prop")}>
            <Ico name="layout" className={c("ico")} />
            <div>
              <b>{t.proposalTitle}</b>
              <br />
              <small>{t.proposalSub}</small>
            </div>
            <span style={{ marginLeft: "auto", color: "#bd4a20" }}>
              <Ico name="up" className={c("ico")} />
            </span>
          </div>
        </div>
      </div>
      <div className={c("sample")}>
        <span className={c("avatar team")}>R</span>
        <div>
          <b>{t.updateTitle}</b>
          <p>{t.updateBody}</p>
        </div>
      </div>
    </div>
  );
}

/** The FAQ, as the mockup's details list. */
export function Faq({ t, contactHref, cx: c }: { t: FaqCopy; contactHref: string; cx: Cx }) {
  return (
    <section className={c("website-faq")} id="website-faq">
      <div className={c("shell faq-layout")}>
        <div className={c("faq-intro")}>
          <span className={c("eyebrow")}>{t.eyebrow}</span>
          <h2>
            {t.title}
            <br />
            {t.titleBr}
          </h2>
          <p>{t.body}</p>
          <a href={contactHref}>
            {t.contact} <Ico name="up" className={c("ico")} />
          </a>
        </div>
        <div className={c("faq-list")}>
          {t.items.map((item) => (
            <details key={item.q}>
              <summary>
                {item.q}
                <span />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

