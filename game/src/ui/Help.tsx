import { createContext, useContext, useState, type ReactNode } from 'react';
import { allCards, getCard, UPGRADE_BONUS } from '../engine/combat';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '../engine/run';
import { CHORE_HP_PENALTY, PHASE_BOSS, VERSIONS } from '../brawl/brawl';
import {
  BATTLE_HANDOVER_CAP,
  CHORE_DUMP_SLIDER,
  DAYOFF_REMOTE_GIVE,
  HIGH_HANDOVER,
  LUNCH_HEAL,
  MAX_GIVE_PER_MEETING,
  MAX_SANITY,
  MEETING_MAX_GIVE,
  MIN_DECK,
  SHRED_MAX,
  REST_HEAL,
  WEEKEND_HEAL,
} from '../engine/run';
import { BASE_TICKETS_BY_KIND, BONUS_TICKETS_BY_KIND, NODE_INFO, TOTAL_DAYS, WAVER_MAX } from '../engine/calendar';
import { MEMORIES } from '../story/memories';
import { CardView } from './CardView';
import { PixelSprite } from './PixelSprite';
import { AVATARS, CARD_ART } from './sprites';
import { loadTutorial, replayTutorial, resetTutorial, setTutorialOff, TUTORIALS, type TutorialId } from './Tutorial';

/** 任何畫面都能呼叫的「打開說明」 */
export const OpenHelpContext = createContext<() => void>(() => {});
export const useOpenHelp = () => useContext(OpenHelpContext);

export const TABS = ['目標與流程', '戰鬥', '卡牌', '抽卡與交接', '最終驗收', '登場人物', '結局與存檔', '難度模式', '教學'] as const;
export type Tab = (typeof TABS)[number];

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

const Avatar = ({ id }: { id: string }) => <PixelSprite sprite={AVATARS[id]} scale={2} />;

/** 教學分頁：看過哪些、重看、重置、開關 */
function TutorialTab({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState(loadTutorial);
  const [note, setNote] = useState('');
  const refresh = () => setData(loadTutorial());

  function replay(id: TutorialId) {
    const playing = replayTutorial(id);
    if (playing) onClose();
    else setNote(`下次進到「${TUTORIALS[id].name}」的畫面時，會再播一次。`);
    refresh();
  }

  return (
    <>
      <p>第一次進到某個畫面時，畫面會變暗，只亮出要介紹的地方，一步一步說明。按 Enter／空白鍵下一步，Esc 跳過。</p>
      <div className="tut-list">
        {(Object.keys(TUTORIALS) as TutorialId[]).map((id) => (
          <div key={id} className="tut-item">
            <span>
              {data.seen.includes(id) ? '✅' : '⬜'} {TUTORIALS[id].name}
            </span>
            <button type="button" className="btn tiny" onClick={() => replay(id)}>
              ▶ 重看
            </button>
          </div>
        ))}
      </div>
      {note && <p className="help-key">{note}</p>}
      <button
        type="button"
        className="btn"
        onClick={() => {
          resetTutorial();
          refresh();
          setNote('全部重置了：每套教學都會在下次進到該畫面時重新出現。');
        }}
      >
        🔄 全部重置
      </button>{' '}
      <button
        type="button"
        className="btn"
        onClick={() => {
          setTutorialOff(!data.off);
          refresh();
        }}
      >
        {data.off ? '🔔 重新開啟教學提示' : '🔕 關閉教學提示'}
      </button>
      {data.off && <p className="dim">教學提示已關閉，新畫面不會再自動跳出教學。</p>}
    </>
  );
}

export function HelpContent({ tab, onClose }: { tab: Tab; onClose: () => void }) {
  switch (tab) {
    case '目標與流程':
      return (
        <>
          <p>
            你是「AI未來」的工程師<b>小穎</b>，剛寄出離職信。老闆王老大決定讓公司自己做的 AI <b>小桓</b>接手你的工作。
            你要撐過最後 {TOTAL_DAYS} 個工作天（4 週），把工作交接好，然後體面地離開。
          </p>
          <div className="help-flow">
            <span>早晨回憶</span>→<span>選今天的行程</span>→<span>週五 Boss</span>→<span>交接會議</span>→<span>週末</span>→<span>…第 4 週週五 交接驗收</span>→<span>結局</span>
          </div>
          <Row icon="📅" title="月曆與行程">
            每週一是例行公事、週五是 Boss，其他日子從 2～3 個行程裡挑一個（月曆上的 ？）。每週保證有一天能開交接會議。
          </Row>
          <Row icon={NODE_INFO.routine.icon + NODE_INFO.urgent.icon} title="上班（戰鬥）">
            例行公事比較好打；臨時需求比較難，但抽卡券多。越後面的週，工作越難。精神歸零就提前崩潰。
          </Row>
          <Row icon={NODE_INFO.pantry.icon} title="茶水間">遇到同事，二選一怎麼回應。可能回精神、加交接、拿到卡、多抽卡，或打開碎紙機。</Row>
          <Row icon={NODE_INFO.lunch.icon} title="午休">吃飯回 {LUNCH_HEAL} 精神，或用碎紙機一次丟掉最多 {SHRED_MAX} 張牌（自己至少留 {MIN_DECK} 張）。適合丟雜事和弱牌。</Row>
          <Row icon={NODE_INFO.meeting.icon} title="交接會議">最多交 {MEETING_MAX_GIVE} 張牌給小桓。</Row>
          <Row icon={NODE_INFO.boss.icon} title="週五 Boss">
            每週最大的麻煩：王老大的慰留談話、兆大郎的臨時大案子、教會小桓。打完抽卡，再開一次交接會議（最多 {MAX_GIVE_PER_MEETING} 張）。
          </Row>
          <Row icon="🏠" title="週末">精神回滿（{WEEKEND_HEAL}），順便想起一些以前的事。</Row>
          <Row icon={NODE_INFO.dayoff.icon} title="第 4 週週四：特休">驗收前一天，四選一。最後一次交接會議前會先提醒你。</Row>
          <Row icon={NODE_INFO.final.icon} title="第 4 週週五：交接驗收">驗收大亂鬥。你操控小桓打客戶「國軍」，交接 % 越高小桓越強。失敗可以重試一次。</Row>
          <Row icon="📷" title="回憶">每天早上、週末、特休都會想起一段往事，共 {MEMORIES.length} 段。收進主畫面的「回憶相簿」，收集越多，結局最後一幕越長。</Row>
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
          <Row icon="🧠" title="精神">小穎的血量（上限 {MAX_SANITY}），會帶到隔天。每天下班回 {REST_HEAL}、週末回滿。歸零就崩潰；崩潰或被慰留可以從那週的週一重來。</Row>
          <Row icon="🛡️" title="推託">擋施壓用的護盾。只在這回合有效，下回合開始歸零。</Row>
          <Row icon="⏎" title="結束回合">按「結束回合」。工作會照預告行動，然後你重新抽 5 張手牌。</Row>
          <h4>工作卡怎麼看</h4>
          <Row icon="📄" title="工作量">這件工作的血量。用處理牌清到 0 就完成了。</Row>
          <Row icon="💢" title="回合結束時：扣你 N 精神">
            這是工作的<b>下一步行動預告</b>。你按「結束回合」後才會發生，<b>推託可以擋</b>。
          </Row>
          <Row icon="⏰" title="截止時間">每回合倒數 1，被催促時倒數 2。倒數到 0 直接扣精神，<b>推託擋不住</b>，然後重新倒數。快到期的工作卡會閃紅。</Row>
          <Row icon="⏩➕🗑️" title="其他行動">催促（截止時間多 -1）、追加工作、塞雜事卡進你的牌組。</Row>
          <Row icon="🟧" title="甩鍋與擋掉">
            甩鍋牌處理的是工作的<b>行動預告</b>（施壓、催促、追加、塞雜事）：「擋掉」＝這回合的行動不發生；「甩給另一件工作」＝施壓改扣那件工作的工作量。工作卡上會蓋章顯示。<b>截止時間到期的傷害擋不住</b>，只能把工作做完或延後截止。
          </Row>
          <Row icon="🔮" title="結束回合預告">「結束回合」旁邊會寫現在按下去預計扣多少精神，以及來自施壓、到期還是雜事。</Row>
          <Row icon="🪤" title="動搖值（只在王老大的慰留談話）">
            王老大的話術會扣精神，也會讓「我要不要留下來……」量表上升（上限 {WAVER_MAX}）。<b>推託擋不住動搖，甩鍋可以</b>。
            量表滿了你就會被慰留，本局直接結束。「打開 104」「想起上次加班到半夜」「午休去散步」「離職信草稿」可以降低動搖。
          </Row>
          <Row icon={<PixelSprite sprite={CARD_ART.meeting_notes} scale={2} />} title="雜事">
            工作塞給你的垃圾牌，大多打不出來，有的卡在手上還會扣精神。下班時只會留下 1～2 張在牌組裡，其他當天處理掉。
          </Row>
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
          <Row icon="🟪" title="心法.cfg">持續 3 回合的被動效果（打出的這回合不算），結束後自動失效。再打一張同樣的心法會疊加效果，並把回合數重設。打出後就移出這場戰鬥。</Row>
          <Row icon="⬜" title="雜事.txt">敵人塞給你的垃圾牌，大多無法打出。</Row>
          <h4>四種品質（星星越多越稀有）</h4>
          <div className="help-cards">
            {['grind', 'tune_prompt', 'ship_mvp', 'on_time'].map((id) => (
              <CardView key={id} card={getCard(id)} size="small" />
            ))}
          </div>
          <p>
            普通 → 稀有 ★ → 史詩 ★★ → 傳說 ★★★。品質越高效果越強，<b>交接價值也越高</b>。
            交接會議選牌時，卡片底部會顯示「📦 交給小桓 +N%」：這張牌<b>交出去</b>時會增加的交接進度；戰鬥中打出它不會加。
          </p>
          <h4>常見關鍵字</h4>
          <Row icon="♻" title="消耗">打出後這場戰鬥就不會再出現。</Row>
          <Row icon="📦" title="交接 +N（卡片效果）">卡片說明文字裡寫的「交接 +N」：戰鬥中打出就累積交接進度，不用交出去，但所有戰鬥加起來最多 {BATTLE_HANDOVER_CAP}%。</Row>
          <Row icon="🪤" title="動搖 -N">降低動搖值，只在王老大的慰留談話有用。</Row>
          <Row icon="😴 / 💪" title="擺爛 / 責任感">有些牌會讓你更擺爛或更有責任感，會影響結局。</Row>
        </>
      );

    case '抽卡與交接':
      return (
        <>
          <h4>🎰 下班抽卡</h4>
          <Row icon="🎟" title="抽卡券">
            例行公事 {BASE_TICKETS_BY_KIND.routine} 張、臨時需求 {BASE_TICKETS_BY_KIND.urgent} 張、週五 Boss {BASE_TICKETS_BY_KIND.boss} 張；
            精神剩一半以上 +1；3 回合內收工 +1（例行公事最多只加 {BONUS_TICKETS_BY_KIND.routine} 張）。
          </Row>
          <Row icon="🃏" title="翻牌">點卡背翻開，或按「全部翻開」。抽到的牌全部加進牌組。</Row>
          <Row icon="📊" title="機率">普通 55%、稀有 30%、史詩 12%、傳說 3%。一次抽 2 張以上，保底 1 張稀有。</Row>
          <h4>📦 交接</h4>
          <Row icon={<Avatar id="bot_thinking" />} title="什麼時候能交">
            「交接會議」行程最多 {MEETING_MAX_GIVE} 張；週五 Boss 打完最多 {MAX_GIVE_PER_MEETING} 張；特休選「遠端」再交 {DAYOFF_REMOTE_GIVE} 張。自己至少留 {MIN_DECK} 張。
          </Row>
          <Row icon="📈" title="交接進度">交出去的牌的交接值加總，加上戰鬥中的交接效果（最多 {BATTLE_HANDOVER_CAP}%），再加上茶水間事件的加成。</Row>
          <Row icon={<Avatar id="bot_confident" />} title="交接 % → 小桓版本">
            {VERSIONS.map((v, i) => `${v.min}%${VERSIONS[i + 1] ? `–${VERSIONS[i + 1].min - 1}%` : ' 以上'} 是 ${v.version}`).join('、')}。
            版本越高，最終驗收時穩定度越高、跑越快、火力越強、幻覺越少。
          </Row>
          <Row icon={<PixelSprite sprite={CARD_ART.meeting_notes} scale={2} />} title="甩鍋（交雜事）">
            雜事也能交出去，交接 % 會增加一點，牌組也變乾淨。但擺爛 {CHORE_DUMP_SLIDER}，而且小桓每收到一張雜事，驗收時穩定度上限 -{CHORE_HP_PENALTY}、幻覺更常發生，還會多一個壞習慣：
            會議記錄＝驗收中被拉去開會、AI 文章＝畫面被轉傳文章擋住、簽核單＝升級前要先跑流程。
          </Row>
          <p className="help-key">
            小訣竅：交太少，小桓驗收會很慘；交太多，自己的牌組太薄，撐不過戰鬥（尤其是王老大的慰留談話）。目標是驗收前交接 ≥ {HIGH_HANDOVER}%。
          </p>
        </>
      );

    case '最終驗收':
      return (
        <>
          <p>
            第 4 週週五是<b>驗收大亂鬥</b>：即時動作戰，你坐在小桓旁邊握著鍵盤，最後一次幫它一把。
          </p>
          <Row icon="🕹" title="操作">電腦用 <b>WASD 或方向鍵</b>移動（可以斜走）；手機<b>按住畫面任何地方</b>會出現搖桿，往哪拖就往哪走、放開就停。回覆郵件會<b>自動發射</b>，打向最近的需求。按 Esc 或右上角「⏸ 暫停」暫停。</Row>
          <Row icon="📈" title="升級">打掉需求會掉經驗。升級時從 3 個「小穎的遠端支援」選 1 個，例如多發郵件、護盾、繞身的會議通知。</Row>
          <Row icon="👔" title="流程">前 1 分鐘是小需求，接著出現會分裂的「需求變更」；約 {PHASE_BOSS / 60} 分鐘後客戶「國軍」登場，打倒他就通過。</Row>
          <Row icon="🌀" title="幻覺事件">小桓偶爾會方向顛倒、把郵件寄給王老大、看到不存在的需求、或暴衝停不下來。交接越高越少發生，甩給它的雜事越多越常發生。</Row>
          <Row icon={<Avatar id="bot_thinking" />} title="閃回">小桓穩定度第一次很低時，會想起「實驗品 #3」的回憶，回復一些穩定度。</Row>
          <Row icon="🏖️" title="特休的加成">找菁姐吃午餐＝幻覺變少；跟昱甲打聽＝國軍血量變少。</Row>
          <Row icon="🔁" title="重試">失敗可以重跑一次流程；第二次失敗就算驗收失敗。</Row>
        </>
      );

    case '登場人物':
      return (
        <>
          <Row icon={<Avatar id="ying_normal" />} title="小穎（你）">工程師，待了三年。全公司唯一知道正式環境密碼的人。這就是問題所在。</Row>
          <Row icon={<Avatar id="bot_confident" />} title="小桓">公司自研的 AI agent，你的接班人。很有自信，答案錯得也很有自信。它的第一版，是你週末偷偷做的「實驗品 #3」。</Row>
          <Row icon={<Avatar id="wang" />} title="王老大（老闆）">每季換一個願景，這季是 AGI。口頭禪：「這個 AI 做不就好了？」第 1 週 Boss。</Row>
          <Row icon={<Avatar id="shufu" />} title="兆大郎（主管）">工作往下丟、功勞往上送。口頭禪：「這個你應該很快吧？」第 2 週 Boss。</Row>
          <Row icon={<Avatar id="fuli" />} title="福利札（PM）">甘特圖狂人，每天改時程。口頭禪：「這個很簡單吧？就改一個按鈕。」</Row>
          <Row icon={<Avatar id="yage" />} title="野格（人資）">辦離職比辦入職熟練，什麼都要「跑個流程」。下班抽卡的主持人。</Row>
          <Row icon={<Avatar id="jing" />} title="菁姐（老鳥）">待了 15 年，送走 8 任主管。講話一刀見血，但每一刀都是對的。</Row>
          <Row icon={<Avatar id="yujia" />} title="昱甲（八卦王）">消息比公司公告還快，開過的賭盤你從來沒贏過。</Row>
        </>
      );

    case '結局與存檔':
      return (
        <>
          <Row icon="🏆" title="完美離職">驗收通過、交接 ≥ {HIGH_HANDOVER}%、偏責任感。</Row>
          <Row icon="😎" title="職場仙人">驗收通過、交接 ≥ {HIGH_HANDOVER}%、偏擺爛。</Row>
          <Row icon="😵" title="過勞">驗收失敗或交接不足，偏責任感。</Row>
          <Row icon="🚫" title="業界黑名單">驗收失敗或交接不足，偏擺爛。</Row>
          <Row icon="🚪" title="提前崩潰">任何一天精神歸零。</Row>
          <Row icon="🪤" title="被慰留">王老大的慰留談話中，動搖值滿了。</Row>
          <p className="dim">擺爛↔責任感會隨著出牌、茶水間的選擇、甩雜事慢慢變化，結局畫面會顯示。</p>
          <h4>💾 存檔</h4>
          <Row icon="🔄" title="自動存檔">遊戲進行中，進度有任何變化都會存到「自動存檔」，主畫面按「▶ 繼續」就回到這裡。開始新遊戲（只要選難度）會取代自動存檔。</Row>
          <Row icon="📥" title="手動存檔（5 格）">遊戲中右上角「📥 存檔」，把目前進度存到一格（例如 Boss 戰前留個備份），存好就固定不動。從主畫面「📂 讀取存檔」讀進來後接著玩，之後的進度存在自動存檔，那一格不會被改掉。</Row>
          <Row icon="💾" title="備份／還原">存檔放在瀏覽器裡，清除瀏覽資料或換裝置就會不見。主畫面「💾 備份／還原」可以把所有存檔、解鎖的難度、回憶相簿匯出成一串備份碼（複製或下載成檔案），到新的手機或瀏覽器貼上就能還原。</Row>
          <Row icon="🏠" title="回主畫面">遊戲中右上角「🏠 回主畫面」，進度不會丟失。</Row>
          <Row icon="📷" title="回憶相簿">收集到的回憶跨存檔保留，在主畫面可以重看。</Row>
          <h4>🎵 音樂與音效</h4>
          <Row icon="🎚" title="音量">主畫面可以用滑桿調音樂、音效音量；遊戲中右上角的 🎵／🔊 可以快速開關。設定會記住。</Row>
          <p className="dim">存檔放在瀏覽器裡，換瀏覽器或清除瀏覽資料會不見。</p>
        </>
      );

    case '難度模式':
      return (
        <>
          <p>走完一次驗收（不論好壞結局）就會解鎖下一個難度。被慰留、提前崩潰不算。解鎖紀錄跨存檔保留，刪存檔也不會掉。</p>
          {DIFFICULTY_ORDER.map((id) => {
            const d = DIFFICULTIES[id];
            return (
              <Row key={id} icon={d.icon} title={`${d.label}模式${d.unlock ? `（${d.unlock}後解鎖）` : ''}`}>
                {d.desc}
              </Row>
            );
          })}
          <h4>🔥 困難專屬卡</h4>
          <p className="dim">只會在困難、地獄模式的下班抽卡出現，卡片類型前面有 🔥。</p>
          <div className="help-cards">
            {allCards()
              .filter((c) => c.hardOnly)
              .map((c) => (
                <CardView key={c.id} card={c} />
              ))}
          </div>
          <h4>💀 地獄專屬卡</h4>
          <p className="dim">只會在地獄模式的下班抽卡出現，卡片類型前面有 💀。困難卡是「加」，地獄卡是「乘」。</p>
          <div className="help-cards">
            {allCards()
              .filter((c) => c.hellOnly)
              .map((c) => (
                <CardView key={c.id} card={c} />
              ))}
          </div>
          <Row icon="⬆" title="強化過的牌">升級套件強化的牌名字後面會多一個「+」，處理／推託 +{UPGRADE_BONUS}，整局保留，也可以交給小桓。</Row>
        </>
      );

    case '教學':
      return <TutorialTab onClose={onClose} />;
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
          <HelpContent tab={tab} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
