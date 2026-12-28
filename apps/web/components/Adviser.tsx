"use client";

import { useState } from "react";
import { formatPounds, products } from "@alcove/core";
import { cm } from "@/lib/words";
import { Icon } from "./Icon";
import { ProductPhoto } from "./ProductPhoto";

/** Bar heights for the drawing of a voice, in percent. */
const WAVE = [22, 40, 64, 38, 82, 56, 96, 70, 44, 88, 60, 34, 74, 48, 26];
const EXAMPLE_BUDGET_PENCE = 150_000;
const example = products.find((p) => p.category === "sofa" && p.pricePence <= EXAMPLE_BUDGET_PENCE) ?? products[0]!;
const prompts = ["Find a chair for a small room", "What goes with this sofa?", "Will it fit through my door?"];

/**
 * The look of the furniture adviser, with no adviser behind it yet: nothing is sent, and the microphone is never used.
 * To connect it, keep messages in state, enable the controls in the composer, and drop the notes that say it's a preview.
 */
export function Adviser({ onClose }: { onClose: () => void }) {
  const [byVoice, setByVoice] = useState(false);
  return (
    <section className="adviser" id="adviser" aria-labelledby="adviser-title">
      <header className="adviser-head">
        <div>
          <h2 id="adviser-title">Furniture adviser</h2>
          <p className="muted">Coming soon</p>
        </div>
        <button className="icon-button adviser-close" aria-label="Close adviser" onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className="segments" role="group" aria-label="How to talk to the adviser">
        <button aria-pressed={!byVoice} onClick={() => setByVoice(false)}><Icon name="chat" size={18} /> Chat</button>
        <button aria-pressed={byVoice} onClick={() => setByVoice(true)}><Icon name="mic" size={18} /> Voice</button>
      </div>

      {byVoice ? (
        <div className="voice">
          <div className="wave" aria-hidden="true">{WAVE.map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}</div>
          <p className="voice-title">Say what you're looking for</p>
          <p className="muted">“A reading chair that fits by the window.”</p>
          <button className="mic" aria-label="Start talking" aria-describedby="adviser-note" disabled><Icon name="mic" size={32} /></button>
        </div>
      ) : (
        <>
          <div className="messages" role="log" aria-label="Conversation" tabIndex={0}>
            <p className="messages-label">Example conversation</p>
            <p className="message">Hello. Tell me about your room and I'll suggest pieces that fit it.</p>
            <p className="message mine">I need a sofa under {formatPounds(EXAMPLE_BUDGET_PENCE)}.</p>
            <div className="message">
              <p>The {example.name} is {cm(example.size.width)} cm wide.</p>
              <div className="suggestion">
                <ProductPhoto product={example} />
                <span><strong>{example.name}</strong>{formatPounds(example.pricePence)}</span>
              </div>
            </div>
          </div>
          <div className="prompts">{prompts.map((text) => <button key={text} disabled aria-describedby="adviser-note">{text}</button>)}</div>
          <div className="composer">
            <input id="adviser-message" aria-label="Message to the adviser" aria-describedby="adviser-note" placeholder="Ask about furniture" disabled />
            <button className="icon-button" aria-label="Speak instead" aria-describedby="adviser-note" disabled><Icon name="mic" /></button>
            <button className="icon-button send" aria-label="Send" aria-describedby="adviser-note" disabled><Icon name="send" /></button>
          </div>
        </>
      )}
      <p className="adviser-note" id="adviser-note">This is a preview. The adviser can't reply yet.</p>
    </section>
  );
}
