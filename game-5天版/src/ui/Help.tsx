import { createContext, useContext, useState, type ReactNode } from 'react';
import { getCard } from '../engine/combat';
import { FINAL_TURN_LIMIT, FIXES_PER_TURN } from '../engine/review';
import {
  BASE_TICKETS,
  CHORE_DUMP_SLIDER,
  HIGH_HANDOVER,
  MAX_GIVE_PER_MEETING,
  MIN_DECK,
  REST_HEAL,
  XIAOHUAN_BUILTIN,
} from '../engine/run';
import { CardView } from './CardView';
import { PixelSprite } from './PixelSprite';
import { AVATARS, CARD_ART } from './sprites';

/** 任何畫面都能呼叫的「打開說明」 */
export const OpenHelpContext = createContext<() => void>(() => {});
export const useOpenHelp = () => useContext(OpenHelpContext);

const TABS = ['目標與流程', '戰鬥', '卡牌', '抽卡與交接', '週五驗收', '結局與存檔'] as const;
type Tab = (typeof TABS)[number];

function Row({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="help-row">
      <div className="help-icon">{icon}</div>
      <div>
        <b>{title}</b>
        <div>{children}</div>
      </div>
    </div>
  );
}

function Content({ tab }: { tab: Tab }) {
  switch (tab) {
    case '目標與流程':
      return (
        <>
          <p>
            你是長留智能的工程師<b>小穎</b>，剛寄出離職信。老闆王老大決定讓公司自己做的 AI <b>小桓</b>接手你的工作。
            你要撐過最後一週，把工作交接好，然後體面地離開。
          </p>
          <div className="help-flow">
            <span>週一 戰鬥</span>→<span>抽卡</span>→<span>交接會議</span>→<span>週二…</span>→<span>週三…</span>→<span>週四 特休</span>→<span>週五 驗收</span>→<span>結局</span>
          </div>
          <Row icon="⚔️" title="週一～週三：上班（戰鬥）">用卡牌把當天的工作處理完。精神歸零就提前崩潰，遊戲結束。</Row>
          <Row icon="🎰" title="下班：抽卡">依表現拿到抽卡券，翻開的牌全部加進你的牌組。</Row>
          <Row icon="📦" title="下班：交接會議">挑幾張牌交給小桓。交出去的牌你就用不到了，但小桓週五會用它們。</Row>
          <Row icon="🏖️" title="週四：特休（四選一）">遠端再交 2 張牌、找菁姐學驗收技巧（修正額度 +1）、找昱甲打聽（驗收工作量 -6），或關機真的放假（偏擺爛）。最後一次交接會議會先提醒你。</Row>
          <Row icon="👔" title="週五：交接驗收">你不能出牌。小桓提出出牌計畫，你負責抓出裡面的幻覺。</Row>
          <p className="help-key">
            核心兩難：<b>好牌留著自己撐，還是交出去讓小桓驗收時好打？</b>
          </p>
        </>
      );

    case '戰鬥':
      return (
        <>
          <Row icon="⚡" title="體力">每回合 3 點，打牌要花費（卡片左上角的數字），每回合開始補滿。</Row>
          <Row icon="🖐" title="出牌">
            把牌<b>往上拖曳</b>就會打出。需要目標的牌，拖到某件工作上再放開（會出現黃色箭頭）。也可以直接點牌。
          </Row>
          <Row icon="🧠" title="精神">小穎的血量，會帶到隔天。每天下班回復 {REST_HEAL}。歸零就崩潰。</Row>
          <Row icon="🛡️" title="推託">擋施壓用的護盾。只在這回合有效，下回合開始歸零。</Row>
          <h4>工作卡怎麼看</h4>
          <Row icon="📄" title="工作量">這件工作的血量。用處理牌清到 0 就完成了。</Row>
          <Row icon="💢" title="回合結束時：扣你 N 精神">
            這是工作的<b>下一步行動預告</b>。你按「結束回合」後才會發生，<b>推託可以擋</b>。
          </Row>
          <Row icon="⏰" title="N 回合內沒做完：扣 M 精神">截止時間。倒數到 0 直接扣精神，<b>推託擋不住</b>，然後重新倒數。</Row>
          <Row icon="⏩➕🗑️" title="其他行動">催促（截止時間多 -1）、追加工作、塞雜事卡進你的牌組。</Row>
          <p className="dim">把滑鼠移到工作卡的各個欄位上，會跳出說明。</p>
        </>
      );

    case '卡牌':
      return (
        <>
          <h4>五種類型</h4>
          <Row icon="🟦" title="處理.exe">降低工作量（攻擊）。</Row>
          <Row icon="🟩" title="推託.msg">獲得推託、回復精神（防禦與補血）。</Row>
          <Row icon="🟧" title="甩鍋.fwd">把工作的行動甩給別的工作、擋掉或減半。</Row>
          <Row icon="🟪" title="心法.cfg">整場戰鬥持續有效的被動效果。</Row>
          <Row icon="⬜" title="雜事.txt">敵人塞給你的垃圾牌，大多無法打出，卡在手上會扣精神。</Row>
          <h4>四種品質（星星越多越稀有）</h4>
          <div className="help-cards">
            {['grind', 'tune_prompt', 'ship_mvp', 'on_time'].map((id) => (
              <CardView key={id} card={getCard(id)} size="small" />
            ))}
          </div>
          <p>
            普通 → 稀有 ★ → 史詩 ★★ → 傳說 ★★★。品質越高效果越強，<b>交接價值也越高</b>（卡片底部的「📦 交接 +N%」）。
          </p>
          <h4>常見關鍵字</h4>
          <Row icon="♻" title="消耗">打出後這場戰鬥就不會再出現。</Row>
          <Row icon="😴 / 💪" title="擺爛 / 責任感">有些牌會讓你更擺爛或更有責任感，會影響結局。</Row>
        </>
      );

    case '抽卡與交接':
      return (
        <>
          <h4>🎰 下班抽卡</h4>
          <Row icon="🎟" title="抽卡券">
            基本 {BASE_TICKETS} 張；精神剩一半以上 +1；3 回合內收工 +1。
          </Row>
          <Row icon="🃏" title="翻牌">點卡背翻開，或按「全部翻開」。抽到的牌全部加進牌組。</Row>
          <Row icon="📊" title="機率">普通 55%、稀有 30%、史詩 12%、傳說 3%。一次抽 2 張以上，保底 1 張稀有。</Row>
          <h4>📦 交接會議</h4>
          <Row icon={<PixelSprite sprite={AVATARS.bot_thinking} scale={2} />} title="把牌交給小桓">
            每次最多交 {MAX_GIVE_PER_MEETING} 張，自己至少留 {MIN_DECK} 張。交出去的牌就是小桓週五的牌組。
          </Row>
          <Row icon="📈" title="交接進度">交出去的牌的交接價值加總，再加上戰鬥中「寫交接文件」的少量加成。</Row>
          <Row icon={<PixelSprite sprite={CARD_ART.hallucination} scale={2} />} title="小桓幻覺率">
            交接越完整，週五小桓越少胡說八道。小桓本身還自帶 {XIAOHUAN_BUILTIN.length} 張「幻覺輸出」垃圾牌，交越多好牌越能稀釋它們。
          </Row>
          <Row icon="🗑" title="甩鍋（交雜事）">雜事也能交出去，交接進度會增加，但擺爛 {CHORE_DUMP_SLIDER}，小桓的幻覺率也會上升。</Row>
          <p className="help-key">小訣竅：小桓週五也需要<b>處理牌</b>才能把驗收做完，不要只交補血牌。</p>
        </>
      );

    case '週五驗收':
      return (
        <>
          <p>
            週五你<b>不能出牌</b>。小桓每回合會先列出它的出牌計畫，你審核、修正之後按「✅ 核准執行」。
          </p>
          <Row icon="🌀" title="計畫裡可能有幻覺">
            打錯目標、亂出牌，或是憑空捏造的步驟（例如「git push --force 到 main」，會浪費體力又扣小桓穩定度）。
          </Row>
          <Row icon="🎯" title="把握度">每一步旁邊有小桓自稱的把握度。<b>把握度低的步驟比較可能是幻覺</b>，但不一定。</Row>
          <Row icon="✏️🔁❌" title={`修正額度：每回合 ${FIXES_PER_TURN} 點`}>
            每點可以 ✏️ 改目標、🔁 換成手上另一張牌，或 ❌ 刪掉一步。
          </Row>
          <Row icon="⏳" title={`限時 ${FINAL_TURN_LIMIT} 回合`}>回合內把所有工作處理完就通過；時間到或小桓穩定度歸零就失敗。</Row>
          <p className="dim">每回合執行完，會告訴你這回合有幾個幻覺、你抓到幾個。</p>
        </>
      );

    case '結局與存檔':
      return (
        <>
          <Row icon="🏆" title="完美離職">驗收通過、交接 ≥ {HIGH_HANDOVER}%、偏責任感。</Row>
          <Row icon="😎" title="職場仙人">驗收通過、交接 ≥ {HIGH_HANDOVER}%、偏擺爛。</Row>
          <Row icon="😵" title="過勞">驗收失敗或交接不足，偏責任感。</Row>
          <Row icon="🚫" title="業界黑名單">驗收失敗或交接不足，偏擺爛。</Row>
          <Row icon="🚪" title="提前崩潰">週一～週三精神歸零。</Row>
          <h4>💾 存檔</h4>
          <Row icon="📂" title="3 個存檔欄位">開始遊戲時選一個欄位。每出一張牌都會自動存檔。</Row>
          <Row icon="🏠" title="回主畫面">遊戲中右上角「💾 回主畫面」，進度不會丟失。</Row>
          <p className="dim">存檔放在瀏覽器裡，換瀏覽器或清除瀏覽資料會不見。</p>
        </>
      );
  }
}

export function Help({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(TABS[0]);
  return (
    <div className="help-overlay" onClick={onClose}>
      <div className="window help" onClick={(e) => e.stopPropagation()}>
        <div className="titlebar">
          <span>📖 遊戲說明</span>
          <button type="button" className="btn tiny" onClick={onClose}>✕ 關閉</button>
        </div>
        <div className="help-tabs">
          {TABS.map((t) => (
            <button key={t} type="button" className={`help-tab ${t === tab ? 'active' : ''}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="help-body">
          <Content tab={tab} />
        </div>
      </div>
    </div>
  );
}
