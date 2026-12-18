/**
 * 劇本：開場、早晨回憶、週五 Boss 前、週末、特休、驗收、結局。
 */
import type { EndingId } from '../engine/run';
import { getMemory } from './memories';
import type { Cmd, Scene } from './story';

export const OPENING: Scene = {
  id: 'opening',
  cmds: [
    { bg: 'desk', light: 'day' },
    { say: '週一早上 9:03。「AI未來」，開放式辦公區。' },
    { show: 'ying', at: 'center', face: 'tired' },
    { say: '（按下寄出）……寄出去了。', who: 'ying' },
    { say: '三年。一封信。四百二十七個字，改了十一版。' },
    { emote: 'ying', mark: '…' },
    { say: '十分鐘後。' },
    { show: 'wang', at: 'left', face: 'smug' },
    { shake: true },
    { emote: 'wang', mark: '！' },
    { say: '收到。沒關係，你的工作交給 AI 就好，下個月就不用補人了。', who: 'wang' },
    { face: 'ying', to: 'angry' },
    { emote: 'ying', mark: '💢' },
    { say: '……連問一句為什麼都沒有。', who: 'ying' },
    { hide: 'wang' },
    { show: 'bot', at: 'right', face: 'confident' },
    { say: '您好，我是小桓 v0.3。我已完全理解您的系統。', who: 'bot' },
    { show: 'jing', at: 'left' },
    { say: '它上一次這樣說，是三任主管以前的事了。', who: 'jing' },
    { show: 'yujia', at: 'left', face: 'shock' },
    { emote: 'yujia', mark: '！' },
    { say: '欸欸欸，你真的要走？我賭你年終發完就安靜了。', who: 'yujia' },
    { face: 'ying', to: 'normal' },
    { say: '……這次不一樣。', who: 'ying' },
  ],
};

/** 每天早上：進辦公室 → 看到某樣東西 → 回憶 → 回到現在 */
export const MORNINGS: Scene[] = [
  {
    id: 'morning-0',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center' },
      { say: '刷卡進門的時候，識別證卡了一下。' },
      { emote: 'ying', mark: '…' },
      { say: '……這張照片，好年輕。', who: 'ying' },
      { hide: 'all' },
      { memory: 'badge' },
      { show: 'ying', at: 'center' },
      { show: 'yage', at: 'right' },
      { face: 'yage', to: 'smug' },
      { say: '小穎～離職那天記得把識別證還我喔，要回收的。', who: 'yage' },
      { say: '好。', who: 'ying' },
    ],
  },
  {
    id: 'morning-1',
    cmds: [
      { bg: 'meeting', light: 'day' },
      { show: 'ying', at: 'center' },
      { say: '晨會被改到舊會議室。投影機壞了，大家只好對著白板發呆。' },
      { emote: 'ying', mark: '…' },
      { say: '白板的角落，有一塊怎麼擦都擦不乾淨的痕跡。' },
      { hide: 'all' },
      { memory: 'whiteboard' },
      { show: 'ying', at: 'center' },
      { show: 'shufu', at: 'left', face: 'smug' },
      { say: '好，那今天的需求我就直接寫在白板上囉。小穎，這幾個你應該很快吧？', who: 'shufu' },
      { face: 'ying', to: 'angry' },
      { emote: 'ying', mark: '💢' },
      { say: '……我月底就走了。', who: 'ying' },
      { say: '對啊，所以要趁現在。', who: 'shufu' },
    ],
  },
  {
    id: 'morning-2',
    cmds: [
      { bg: 'pantry', light: 'day' },
      { show: 'ying', at: 'center', face: 'tired' },
      { say: '茶水間的咖啡機又在發出怪聲。你打開櫃子，看到那個杯子。' },
      { hide: 'all' },
      { memory: 'coffee' },
      { show: 'ying', at: 'center' },
      { show: 'jing', at: 'right' },
      { say: '那個杯子你要帶走嗎？不帶的話我拿去裝筆。', who: 'jing' },
      { say: '……菁姐，你還記得那天晚上嗎？', who: 'ying' },
      { face: 'jing', to: 'smug' },
      { say: '記得。你哭得比伺服器的風扇還大聲。', who: 'jing' },
      { face: 'ying', to: 'angry' },
      { emote: 'ying', mark: '💢' },
      { say: '……我沒有哭。', who: 'ying' },
      { face: 'jing', to: 'normal' },
      { say: '聽說舊系統又炸了。去吧，正式員工。', who: 'jing' },
    ],
  },
];

/** 第 2 天之後的早晨（依天數排列） */
export const MORE_MORNINGS: Scene[] = [
  {
    id: 'morning-plant',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center', face: 'tired' },
      { say: '週二。你坐下來，發現桌上那盆多肉又歪了一點。' },
      { emote: 'ying', mark: '…' },
      { hide: 'all' },
      { memory: 'plant' },
      { show: 'ying', at: 'center' },
      { show: 'jing', at: 'right' },
      { say: '還活著？', who: 'jing' },
      { say: '……它還是你？', who: 'ying' },
      { say: '都是。', who: 'jing' },
    ],
  },
  {
    id: 'morning-sticky',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center' },
      { say: '週四。你在整理桌面，手指碰到螢幕邊緣那張褐色的便利貼。' },
      { hide: 'all' },
      { memory: 'sticky' },
      { show: 'ying', at: 'center' },
      { show: 'yujia', at: 'left' },
      { emote: 'yujia', mark: '！' },
      { say: '欸小穎，我剛剛在週五上線了一個小東西，應該沒事吧？', who: 'yujia' },
      { say: '……今天是週四。', who: 'ying' },
      { face: 'yujia', to: 'smug' },
      { say: '對啊，所以是明天的我要煩惱。', who: 'yujia' },
      { face: 'ying', to: 'angry' },
      { emote: 'ying', mark: '💢' },
    ],
  },
  {
    id: 'morning-tshirt',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center', face: 'tired' },
      { say: '第二週，週一。你翻衣櫃翻到底，只剩那件黑客松的 T 恤是乾淨的。' },
      { hide: 'all' },
      { memory: 'tshirt' },
      { show: 'ying', at: 'center' },
      { show: 'wang', at: 'right' },
      { face: 'wang', to: 'shock' },
      { say: '喔！這件衣服我記得！那時候真好啊。', who: 'wang' },
      { say: '……老闆也記得？', who: 'ying' },
      { face: 'wang', to: 'smug' },
      { say: '記得啊。那屆的披薩錢我到現在還沒報帳。', who: 'wang' },
      { emote: 'ying', mark: '…' },
    ],
  },
  {
    id: 'morning-bet',
    cmds: [
      { bg: 'pantry', light: 'day' },
      { show: 'ying', at: 'center' },
      { say: '週三。茶水間的白板上，有人用很醜的字寫了一行：「本週賭盤」。' },
      { hide: 'all' },
      { memory: 'bet' },
      { show: 'ying', at: 'center' },
      { show: 'yujia', at: 'right' },
      { say: '別看了，賠率現在是一賠九。大家都覺得你會被留下來。', who: 'yujia' },
      { say: '那你呢？', who: 'ying' },
      { face: 'yujia', to: 'smug' },
      { say: '我不賭會輸的盤。', who: 'yujia' },
      { face: 'ying', to: 'shock' },
      { emote: 'ying', mark: '！' },
    ],
  },
  {
    id: 'morning-gantt',
    cmds: [
      { bg: 'meeting', light: 'day' },
      { show: 'fuli', at: 'center' },
      { say: '週四。福利札把會議室的投影機打開，畫面上是一張長到要捲動三次的甘特圖。' },
      { face: 'fuli', to: 'smug' },
      { say: '早！我把小桓的交接排進來了。你看，這條紅色的就是你。', who: 'fuli' },
      { show: 'ying', at: 'left' },
      { say: '……我只看到一條很細的線。', who: 'ying' },
      { hide: 'all' },
      { memory: 'gantt' },
      { show: 'ying', at: 'left' },
      { show: 'fuli', at: 'right', face: 'smug' },
      { say: '這個很簡單吧？就把你三年的東西，在兩週內教會它。', who: 'fuli' },
      { face: 'ying', to: 'angry' },
      { emote: 'ying', mark: '💢' },
      { say: '福利札，「很簡單」三個字可以從你的字典裡刪掉嗎？', who: 'ying' },
      { face: 'fuli', to: 'normal' },
      { say: '可以啊，我排一下。下下個 sprint。', who: 'fuli' },
    ],
  },
  {
    id: 'morning-key',
    cmds: [
      { bg: 'pantry', light: 'day' },
      { show: 'ying', at: 'center' },
      { say: '第三週，週一。你在茶水間旁邊那扇門前停下來。門上的牌子寫著「儲藏室」。' },
      { say: '你口袋裡的鑰匙，叮了一聲。' },
      { hide: 'all' },
      { memory: 'key' },
      { show: 'ying', at: 'center' },
      { show: 'jing', at: 'right' },
      { say: '我那把早就丟了。', who: 'jing' },
      { say: '……菁姐，颱風那天你說了什麼，你還記得嗎？', who: 'ying' },
      { say: '我說「伺服器比我們重要」。我現在也這樣覺得。只是伺服器變了。', who: 'jing' },
    ],
  },
  {
    id: 'morning-stock',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center', face: 'tired' },
      { say: '週二。你在拆桌上的東西。最後一個是那個相框。' },
      { hide: 'all' },
      { memory: 'stock' },
      { show: 'ying', at: 'center' },
      { show: 'wang', at: 'left', face: 'shock' },
      { shake: true },
      { say: '小穎！你知道嗎，我們明年真的要上市了！', who: 'wang' },
      { emote: 'ying', mark: '…' },
      { face: 'ying', to: 'smug' },
      { say: '老闆，這句話你說了三年。', who: 'ying' },
      { face: 'wang', to: 'smug' },
      { say: '所以越來越接近了啊！', who: 'wang' },
    ],
  },
  {
    id: 'morning-chair',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center' },
      { say: '週三。隔壁的椅子被推了過來，擋住你的走道。上面貼著野格的紙條：「待回收」。' },
      { hide: 'all' },
      { memory: 'chair' },
      { show: 'ying', at: 'center' },
      { show: 'yage', at: 'right' },
      { say: '啊，那張椅子擋到你了嗎？下週會跟你的一起收走喔～', who: 'yage' },
      { say: '……一起收走。', who: 'ying' },
      { face: 'yage', to: 'smug' },
      { say: '對呀，成雙成對，比較好入帳。', who: 'yage' },
    ],
  },
  {
    id: 'morning-plaque',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center' },
      { show: 'bot', at: 'right', face: 'thinking' },
      { say: '小穎，我在您的抽屜裡偵測到一個壓克力物體。請問它的用途是？', who: 'bot' },
      { say: '……那是獎牌。', who: 'ying' },
      { hide: 'all' },
      { memory: 'plaque' },
      { show: 'ying', at: 'center' },
      { show: 'bot', at: 'right', face: 'confident' },
      { say: '我明白了。所以我接手之後，也會成為基石嗎？', who: 'bot' },
      { emote: 'ying', mark: '…' },
      { say: '……你最好不要。', who: 'ying' },
    ],
  },
  {
    id: 'morning-ticket',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'ying', at: 'center', face: 'tired' },
      { say: '最後一週，週一。你在錢包的夾層裡翻到一張褪色的票根。' },
      { hide: 'all' },
      { memory: 'ticket' },
      { show: 'ying', at: 'center' },
      { show: 'bot', at: 'right', face: 'thinking' },
      { say: '小穎，根據我的計算，您過去三年的平均下班時間是 21:47。', who: 'bot' },
      { say: '……這週我想試試 18:00。', who: 'ying' },
      { face: 'bot', to: 'confident' },
      { say: '已排入行事曆。我會負責提醒您。', who: 'bot' },
    ],
  },
  {
    id: 'morning-drafts',
    cmds: [
      { bg: 'night', light: 'night' },
      { show: 'ying', at: 'center' },
      { say: '週二，早上七點。你提早到公司整理交接文件，整層樓只有你一個人。' },
      { say: '共用硬碟裡，有一個你從沒看過的資料夾。' },
      { hide: 'all' },
      { memory: 'drafts' },
      { bg: 'pantry', light: 'day' },
      { show: 'ying', at: 'left' },
      { show: 'jing', at: 'right' },
      { say: '早。你今天怎麼這麼早？', who: 'jing' },
      { emote: 'ying', mark: '…' },
      { say: '……菁姐，你有沒有想過，換個地方泡茶？', who: 'ying' },
      { say: '每年都想。', who: 'jing' },
      { say: '茶水間安靜了很久。咖啡機又發出了怪聲。' },
    ],
  },
  {
    id: 'morning-video',
    cmds: [
      { bg: 'meeting', light: 'day' },
      { show: 'fuli', at: 'left' },
      { say: '週三。福利札在會議室裡排練驗收流程，投影幕上播著一段很舊的錄影。' },
      { say: '我找到公司第一次 demo 的影片，想說可以參考一下流程。', who: 'fuli' },
      { show: 'ying', at: 'center' },
      { face: 'ying', to: 'shock' },
      { emote: 'ying', mark: '！' },
      { face: 'fuli', to: 'shock' },
      { say: '……關掉。拜託。', who: 'ying' },
      { hide: 'all' },
      { memory: 'video' },
      { show: 'ying', at: 'center' },
      { show: 'bot', at: 'right', face: 'thinking' },
      { say: '小穎，影片裡那個說「AI 在學習」的人，是在說我嗎？', who: 'bot' },
      { say: '……那時候還沒有你。但他說的，好像就是你。', who: 'ying' },
    ],
  },
];

/** 王老大慰留成功（動搖值滿） */
export const RETAINED_SCENE: Scene = {
  id: 'retained',
  cmds: [
    { bg: 'boss', light: 'evening' },
    { show: 'wang', at: 'center' },
    { show: 'ying', at: 'left', face: 'tired' },
    { say: '……好吧。我再想想。', who: 'ying' },
    { shake: true },
    { emote: 'wang', mark: '！' },
    { face: 'wang', to: 'smug' },
    { say: '我就知道你是自己人！加薪 3%，下個月生效！', who: 'wang' },
    { say: '他拍了拍你的肩。茶已經涼了。' },
    { show: 'bot', at: 'right', face: 'thinking' },
    { say: '小穎，所以我……不用接手了嗎？', who: 'bot' },
    { emote: 'ying', mark: '…' },
    { say: '你把離職信從王老大桌上拿了回來，放進抽屜的最深處。' },
    { bg: 'night', light: 'night' },
    { hide: 'all' },
    { say: '三年後。' },
    { show: 'ying', at: 'center', face: 'broken' },
    { say: '你又打開了那份草稿。第十二版。' },
  ],
};

export const DAYOFF_SCENE: Scene = {
  id: 'dayoff',
  cmds: [
    { bg: 'home', light: 'day' },
    { show: 'ying', at: 'center', face: 'tired' },
    { say: '週四，特休。鬧鐘沒有響，因為你昨晚把它關了。' },
    { say: '手機跳出一則通知：「三年前的今天」。' },
    { hide: 'all' },
    { memory: 'fan' },
    { show: 'ying', at: 'center' },
    { say: '你把電風扇開到最強。它還是會轉。' },
    { say: '……明天就是最後一天了。', who: 'ying' },
  ],
};

export const FINAL_MORNING: Scene = {
  id: 'final-morning',
  cmds: [
    { bg: 'meeting', light: 'day' },
    { say: '週五。驗收日。會議室裡坐著王老大、兆大郎、客戶，還有一台筆電。' },
    { show: 'bot', at: 'center', face: 'thinking' },
    { say: '小穎，我的處理器溫度比平常高 12%。這是「緊張」嗎？', who: 'bot' },
    { show: 'ying', at: 'left' },
    { say: '……大概是。我第一次 demo 也是這樣。', who: 'ying' },
    { show: 'wang', at: 'right', face: 'smug' },
    { shake: true },
    { say: '開始吧！讓客戶看看 AI 的實力！', who: 'wang' },
    { emote: 'ying', mark: '…' },
    { say: '你在小桓旁邊坐下。最後一次，幫它一把。' },
  ],
};

/** 週五 Boss 前 */
export const BOSS_INTROS: Scene[] = [
  {
    id: 'boss-0',
    cmds: [
      { bg: 'boss', light: 'evening' },
      { say: '週五下午四點。王老大的秘書傳來訊息：「老闆想跟你聊聊。」' },
      { show: 'wang', at: 'center', face: 'smug' },
      { say: '小穎啊，坐坐坐。喝茶嗎？這是客戶送的，一斤八千。', who: 'wang' },
      { show: 'ying', at: 'left', face: 'tired' },
      { say: '……老闆，我的離職信——', who: 'ying' },
      { shake: true },
      { emote: 'wang', mark: '！' },
      { face: 'wang', to: 'angry' },
      { say: '公司快上市了！你現在走，等於把期權丟進碎紙機耶。', who: 'wang' },
      { face: 'ying', to: 'angry' },
      { emote: 'ying', mark: '💢' },
      { say: '這是一場談話。也是一場戰鬥。' },
    ],
  },
  {
    id: 'boss-1',
    cmds: [
      { bg: 'meeting', light: 'day' },
      { show: 'shufu', at: 'center', face: 'smug' },
      { say: '小穎，好消息！老闆在 Demo Day 答應客戶「AI 自動化一切」。', who: 'shufu' },
      { show: 'ying', at: 'left' },
      { say: '……那跟我有什麼關係？', who: 'ying' },
      { face: 'shufu', to: 'normal' },
      { say: '我已經開好 ticket 了。截止日是你離職前一天，剛剛好。', who: 'shufu' },
      { emote: 'ying', mark: '…' },
      { say: '你是怎麼做到每一句都這麼剛剛好的？', who: 'ying' },
      { face: 'shufu', to: 'smug' },
      { say: '經驗。', who: 'shufu' },
    ],
  },
  {
    id: 'boss-2',
    cmds: [
      { bg: 'desk', light: 'day' },
      { show: 'bot', at: 'center', face: 'thinking' },
      { say: '小穎，我把整個帳務模組重寫了。現在它比較「優雅」。', who: 'bot' },
      { show: 'ying', at: 'left', face: 'tired' },
      { say: '……它還能跑嗎？', who: 'ying' },
      { face: 'bot', to: 'confident' },
      { say: '根據我的分析，「能跑」不是優雅的必要條件。', who: 'bot' },
      { shake: true },
      { show: 'jing', at: 'right', face: 'angry' },
      { say: '教吧。不然下週驗收，丟臉的是你。', who: 'jing' },
    ],
  },
];

/** 週末（第 1～3 週結束後），順便回精神 */
export const WEEKENDS: Scene[] = [
  {
    id: 'weekend-0',
    cmds: [
      { bg: 'home', light: 'day' },
      { show: 'ying', at: 'center', face: 'tired' },
      { say: '週六。你睡到下午兩點，醒來的第一件事是確認今天不用上班。' },
      { show: 'yujia', at: 'right' },
      { say: '（Slack）聽說王老大週五找你聊了？有沒有被畫餅？餅大嗎？', who: 'yujia' },
      { say: '……很大。大到看不見邊。', who: 'ying' },
      { say: '傍晚，手機響了。是媽媽。' },
      { hide: 'all' },
      { memory: 'phone' },
      { show: 'ying', at: 'center' },
      { say: '……媽，快了。這次是真的快了。', who: 'ying' },
      { say: '週末過去了。精神回復了一些。' },
    ],
  },
  {
    id: 'weekend-1',
    cmds: [
      { bg: 'home', light: 'evening' },
      { show: 'ying', at: 'center' },
      { say: '（打開求職網站）……其實下一家也還沒想好。', who: 'ying' },
      { say: '網站跳出提示：「您的履歷已超過 1000 天未更新」。' },
      { hide: 'all' },
      { memory: 'resume' },
      { show: 'ying', at: 'center' },
      { show: 'jing', at: 'right' },
      { say: '（Line）週末不要想工作。想離職也算工作。', who: 'jing' },
      { face: 'ying', to: 'shock' },
      { emote: 'ying', mark: '！' },
      { say: '菁姐，你怎麼知道我在想什麼？', who: 'ying' },
      { say: '因為我也想了十五年。', who: 'jing' },
      { say: '週末過去了。精神回復了一些。' },
    ],
  },
  {
    id: 'weekend-2',
    cmds: [
      { bg: 'home', light: 'night' },
      { show: 'ying', at: 'center' },
      { show: 'bot', at: 'right', face: 'thinking' },
      { say: '（Slack）小穎，週末打擾了。我想問：人類為什麼要離職？', who: 'bot' },
      { say: '……因為有些東西，待久了就壞掉了。', who: 'ying' },
      { say: '像我嗎？', who: 'bot' },
      { emote: 'ying', mark: '…' },
      { face: 'ying', to: 'smug' },
      { say: '不是。你才 v0.3 而已。', who: 'ying' },
      { say: '你睡不著，打開手機相簿，一直往上滑，滑到最上面。' },
      { hide: 'all' },
      { memory: 'photo' },
      { show: 'ying', at: 'center' },
      { say: '最後一週要開始了。' },
    ],
  },
];

/** 驗收中小桓快撐不住時的閃回 */
export const FLASHBACK: Scene = {
  id: 'flashback',
  cmds: [
    { bg: 'night' },
    { memory: 'prototype' },
    { bg: 'meeting', light: 'day' },
    { show: 'bot', at: 'center', face: 'thinking' },
    { say: '……小穎？我好像，想起了一點什麼。', who: 'bot' },
    { face: 'bot', to: 'confident' },
    { say: '（小桓的穩定度回復了）' },
  ],
};

const ENDING_CLOSERS: Record<EndingId, string> = {
  perfect: '王老大在會議室裡宣布 AI 的勝利。沒有人回頭看你。這樣也好。',
  sage: '六點整。你比任何一天都準時。',
  burnout: '小桓又報錯了。你嘆了口氣，把剛收好的筆電又打開。',
  burnBridge: '你的 Slack 頭像已經變灰了。群組裡有人在問：「這是誰寫的？」',
  collapse: '',
  retained: '',
};

/** 結局最後一幕：收集到的回憶越多，這段話越長 */
export function epilogueScene(collected: string[], ending: EndingId): Scene {
  const cmds: Cmd[] = [
    { bg: 'night' },
    { show: 'ying', at: 'center' },
    { say: '晚上六點。最後一次打卡。' },
    { say: ENDING_CLOSERS[ending] },
  ];
  const lines = collected.map((id) => getMemory(id).epilogue);
  if (lines.length > 0) {
    cmds.push({ say: '走之前，你在辦公室裡繞了一圈。' });
    for (const line of lines) cmds.push({ say: line });
  }
  cmds.push({ lightsOff: true });
  cmds.push({ say: '辦公室的燈，一盞一盞熄了。' });
  cmds.push({ hide: 'all' });
  cmds.push({ say: lines.length >= 4 ? '你沒有回頭。但你記得每一件事。' : '你沒有回頭。' });
  return { id: 'epilogue', cmds };
}

/** 失敗後從週一重來：原來是一場夢（依失敗原因各一段） */
export const WAKE_SCENES: Scene[] = [
  {
    id: 'wake-collapse',
    cmds: [
      { bg: 'home', light: 'night' },
      { say: '……嗶。嗶。嗶。' },
      { shake: true },
      { show: 'ying', at: 'center', face: 'shock' },
      { emote: 'ying', mark: '！' },
      { say: '（猛然坐起）……我不是倒在工位上了嗎？', who: 'ying' },
      { bg: 'home', light: 'day' },
      { say: '手機螢幕亮著：週一 07:30。鬧鐘響第三次了。' },
      { face: 'ying', to: 'tired' },
      { say: '……是夢。在夢裡把這禮拜的工作做了一遍，然後崩潰了一遍。', who: 'ying' },
      { say: '枕頭邊的筆電還開著。Slack：0 則未讀。暫時。' },
      { face: 'ying', to: 'normal' },
      { say: '好。這次我知道哪裡會出事了。', who: 'ying' },
    ],
  },
  {
    id: 'wake-retained',
    cmds: [
      { bg: 'home', light: 'night' },
      { show: 'wang', at: 'center', face: 'smug' },
      { say: '「那就再留一年吧，加薪 3%，下個月生效！」', who: 'wang' },
      { hide: 'wang' },
      { shake: true },
      { show: 'ying', at: 'center', face: 'shock' },
      { emote: 'ying', mark: '！' },
      { say: '不要！！', who: 'ying' },
      { bg: 'home', light: 'day' },
      { say: '……房間裡只有你自己，冷氣滴滴答答。手機：週一 07:30。' },
      { face: 'ying', to: 'angry' },
      { emote: 'ying', mark: '💢' },
      { say: '連在夢裡都被慰留。王老大的話術已經可以入侵睡眠了。', who: 'ying' },
      { face: 'ying', to: 'normal' },
      { say: '離職信還在寄件備份裡。這次，我不會點頭。', who: 'ying' },
    ],
  },
  {
    id: 'wake-final',
    cmds: [
      { bg: 'meeting', light: 'evening' },
      { show: 'bot', at: 'right', face: 'crashed' },
      { say: '投影幕上，小桓的 demo 卡在藍底白字。客戶「國軍」緩緩站起來。' },
      { say: '「這，就是你們的交接成果？」' },
      { hide: 'all' },
      { shake: true },
      { bg: 'home', light: 'day' },
      { show: 'ying', at: 'center', face: 'shock' },
      { emote: 'ying', mark: '！' },
      { say: '——哈啊！', who: 'ying' },
      { say: '週一 07:30。驗收還沒開始，小桓也還沒當機。' },
      { face: 'ying', to: 'smug' },
      { say: '還來得及。這禮拜，把它教到能自己扛。', who: 'ying' },
    ],
  },
];

export const SCENES: Record<string, Scene> = Object.fromEntries(
  [OPENING, ...MORNINGS, ...MORE_MORNINGS, RETAINED_SCENE, ...BOSS_INTROS, ...WEEKENDS, DAYOFF_SCENE, FINAL_MORNING, FLASHBACK, ...WAKE_SCENES].map((s) => [s.id, s]),
);
