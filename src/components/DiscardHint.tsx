import { useRef } from 'react';
import { distance, tileName, type Advice } from '../core/discardAdvisor';
import { getTileShort } from '../core/tiles';

function Summary({ option }: { option: Advice['pick'] }) {
  return (
    <span>
      {distance(option.shanten)} · {option.outs} 张有效进张 · 留 {option.bonus} 番宝牌 · {option.safety}
      <span className="route-notes">{option.routes.join('；')}</span>
      {option.ron && <span className="route-notes">默听荣和 · {option.ron}</span>}
    </span>
  );
}

export default function DiscardHint({ advice }: { advice: Advice }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { pick, alternative, reason, visible, threats } = advice;
  return (
    <>
      <button className="discard-hint-bar" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        建议打{' '}
        <strong>
          {tileName(pick.tile)}
          {pick.loss > 0 && '（宝牌）'}
        </strong>
        <span>
          {distance(pick.shanten)} · 进张 {pick.outs} 张
        </span>
        <span className="hint-why">为什么？</span>
      </button>
      <dialog ref={dialog} className="advice-dialog" aria-labelledby="hint-title">
        <header>
          <h2 id="hint-title">建议打 {tileName(pick.tile)}</h2>
          <button className="close-hint" onClick={() => dialog.current?.close()} aria-label="关闭建议">
            关闭
          </button>
        </header>
        <p>
          {reason}。{pick.loss > 0 && <strong>打出这张牌会损失 {pick.loss} 番宝牌。</strong>}
        </p>
        <dl>
          <dt>牌效率</dt>
          <dd>
            {distance(pick.shanten)} · {pick.effective.length} 种有效牌，最多 {pick.outs} 张
          </dd>
          <dt>可见牌</dt>
          <dd>
            {getTileShort(pick.tile.code)} 已见 {visible} 张，含准备打出的这张
          </dd>
          <dt>安全性</dt>
          <dd>
            {pick.safety}
            {threats > 0 && `（关注 ${threats} 家）`}
          </dd>
          <dt>手牌价值</dt>
          <dd>
            保留 {pick.bonus} 番宝牌（含赤宝牌）
            <span className="route-notes">{pick.routes.join('；')}</span>
          </dd>
          {pick.ron && (
            <>
              <dt>默听荣和</dt>
              <dd>{pick.ron}</dd>
            </>
          )}
        </dl>
        <h3>有效进张</h3>
        <div className="outs-grid">
          {pick.effective.map((t) => (
            <div key={t.code}>
              <b>{getTileShort(t.code)}</b>
              <span>
                已见 {t.visible} · 余 {t.left}
              </span>
            </div>
          ))}
          {!pick.outs && '未发现仍有余张的有效牌。'}
        </div>
        <p className="hint-note">
          已见包含手牌、牌河、副露和宝牌指示牌。余张可能在他家手中或王牌里。宝牌本身不能作为役。荣和按普通来牌估算，不含立直、本场、供托和偶发役。
        </p>
        {alternative && (
          <div className="alternative">
            <h3>
              {pick.loss > 0 ? (alternative.loss ? '减少宝牌损失' : '保留宝牌') : '另一种选择'} · 打{' '}
              {tileName(alternative.tile)}
            </h3>
            <Summary option={alternative} />
          </div>
        )}
      </dialog>
    </>
  );
}
