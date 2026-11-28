/* ============================================================
   01_core/i18n.js
   中英双语本地化模块（G.I18N）
   - 默认中文（lang === "zh" 时原样透传，零风险）
   - 读取 URL 参数 ?lang=en/zh -> localStorage("room_demo_lang") -> 默认 "zh"
   - 提供 G.I18N.t(str)、voiceLabel(zhVoice)、toggle()、setLang()、isEn()
   - 全量覆盖 UI、HUD、按钮、道具、房间名、热点、微交互、转场、思考气泡、广播与结局文本
   ============================================================ */
(function (G) {
  "use strict";

  const STORAGE_KEY = "room_demo_lang";

  /** 8 种内心声部与幕后工坊技术声部的英文映射 */
  const VOICE_MAP = {
    寂静: "STILLNESS",
    习惯: "HABIT",
    记忆: "MEMORY",
    躯体: "BODY",
    渲染: "RENDER",
    精灵: "SPRITE",
    算法: "LOGIC",
    音频: "AUDIO",
  };

  /** 全量精确匹配词典（ZH -> EN） */
  const DICT = {
    // ==================== 8 种内心/技术声部 ====================
    "寂静": "STILLNESS",
    "习惯": "HABIT",
    "记忆": "MEMORY",
    "躯体": "BODY",
    "渲染": "RENDER",
    "精灵": "SPRITE",
    "算法": "LOGIC",
    "音频": "AUDIO",

    // ==================== 引擎 / 通用 UI / HUD ====================
    "房间": "THE ROOM",
    "房 间": "THE ROOM",
    "《房间》": "THE ROOM",
    "点击屏幕或按空格键继续": "Click or press Space to continue",
    "完成": "DONE",
    "观察": "INSPECT",
    "观察记录  ·  INSPECTION": "INSPECTION LOG",
    "点击继续  ▸": "Click to continue  ▸",
    "点击结束观察  ×": "Click to close  ×",
    "它静静地停在那里，没有发出任何声音。": "It rests there quietly, making no sound at all.",
    "门外的空间还在整理中，稍后再去看看。": "The space beyond this door isn't ready yet.",
    "离得有点远，先走近一点。": "Too far—step a little closer.",
    "先走到门边再试试。": "Walk up to the door first.",
    "走近一点": "Move closer",
    "已观察": "Examined",
    "TAB · 观察高光已开启": "TAB · Highlights On",
    "夜深了 · 可回卧室休息": "Late night · Rest in bedroom",
    "饱腹度": "SATIETY",
    "WASD 移动  ·  点击互动  ·  TAB 观察高光": "WASD Move  ·  Click Interact  ·  TAB Highlight",
    "手持": "ON",
    "云巢 AI · 晨间托管中（无需离床）": "CloudNest AI · Morning Routine Active (Stay in bed)",
    "开启全息晴空": "Holo-Sky On",
    "呼叫营养配给": "Call Ration",
    "同步云端日程": "Sync Schedule",
    "打开了手电筒。光束能跟着视线方向照亮角落。": "Flashlight on. The beam follows where you look.",
    "关掉了手电筒，省一点电量。": "Flashlight off. Save the battery.",
    "胃里终于暖起来了。": "Warmth finally settles in your stomach.",
    "热气扑得眼前发花，一口咸汤落进空胃里，手脚跟着一点点回暖。": "Steam mists your eyes; a spoonful of warm savory broth hits your empty stomach, and feeling creeps back into your hands.",
    "今晚能弄明白的都差不多了，眼皮也沉得厉害。回卧室床上睡一觉，等天亮再想办法出门吧。": "You've learned all you can tonight, and your eyelids feel heavy. Head back to bed and wait for dawn.",
    "Engine.init: 找不到主 Canvas 元素 #game": "Engine.init: Canvas element #game not found",
    "main.js: 找不到主画布 #game": "main.js: Main canvas #game not found",

    // ==================== 日期 / 时间线 ====================
    "DAY 00 · 托管日": "DAY 00 · MANAGED",
    "停摆第 4 天": "DAY 4 · OFFLINE",
    "停摆第 5 天": "DAY 5 · OFFLINE",

    // ==================== 道具名称 ====================
    "手电筒": "Flashlight",
    "热罐头饭": "Warm Canned Meal",
    "手动开罐器": "Manual Can Opener",
    "火柴盒": "Matchbox",
    "旧电池": "Old Battery",
    "备用钥匙": "Spare Key",
    "小螺丝刀": "Small Screwdriver",
    "一字螺丝刀": "Flathead Screwdriver",
    "厚硬币": "Thick Coin",

    // ==================== 房间标题 ====================
    "卧室": "Bedroom",
    "客厨厅": "Living & Kitchen",
    "阳台": "Balcony",
    "玄关": "Entryway",
    "步行楼梯": "Stairwell",
    "清晨庭院": "Morning Courtyard",
    "幕后工坊": "Dev Studio",

    // ==================== 封面场景（SceneCover） ====================
    "设备替你做的事，重新由手和人来做。": "What machines did for you, your hands must do again.",
    "【  开始体验  】": "[  START GAME  ]",
    "键盘 WASD 移动 · 鼠标点击与拖拽交互 · TAB 观察高光 · M 静音": "WASD Move · Click & Drag to Interact · TAB Highlight · M Mute",
    "✦ 幕后工坊": "✦ DEV STUDIO",
    "第一幕 · 托管日": "ACT I · MANAGED DAY",
    "七点整，床垫微微抬高了十五度，新风送来二十三度的干燥空气。": "At 7:00 sharp, the mattress tilts fifteen degrees, and fresh air hums in at a dry twenty-three.",
    "窗外挂着系统调好的晴空，早饭在八分钟前已经配比完毕。": "A calibrated blue sky glows outside; breakfast was portioned eight minutes ago.",
    "住进这栋楼第三年，你已经记不清上一次亲手拉开窗帘是什么时候。": "Three years in this tower, and you can't recall the last time your own hand drew the curtains.",
    "卧室场景将在 M1-Step 3 注册接入。": "Bedroom scene is not registered yet.",
    "彩蛋 · 幕后工坊": "BONUS · DEV STUDIO",
    "自由走入四个展区，实时拆解画面渲染、精灵切片、跟随算法与合成音频。": "Walk through four live exhibits inspecting rendering, sprite slicing, path-following, and WebAudio synthesis.",
    "幕后工坊展区即将开放。": "Dev Studio is coming soon.",

    // ==================== 卧室场景（SceneBedroom） ====================
    "卧室门": "Bedroom Door",
    "卧室门（回房休息）": "Bedroom Door (Rest)",
    "才刚过七点，屋里的几项晨间安排还没点完。": "It's barely past seven—a few morning prompts are still waiting on the panel.",
    "门外黑得伸手不见五指。床头柜抽屉里好像压着一只旧手电。": "It's pitch-black beyond the door. Isn't there an old flashlight buried in the nightstand drawer?",
    "推开卧室门，外面是漆黑的客厨厅。（M2 场景即将接入）": "Beyond the bedroom door lies a pitch-black living room.",
    "全息窗幕": "Holo-Window",
    "窗帘（拖拽或点击拉动）": "Curtains (Drag or Click)",
    "石英挂钟": "Quartz Wall Clock",
    "风景画": "Framed Landscape",
    "智能睡眠床": "Smart Sleep Bed",
    "床（上床休息 · 推进到清晨）": "Bed (Sleep Until Dawn)",
    "床铺（入睡）": "Bed (Sleep)",
    "床铺": "Bed",
    "床头柜（抽屉微开）": "Nightstand (Drawer Ajar)",
    "床头柜": "Nightstand",
    "旧衣柜": "Old Wardrobe",
    "智能书桌": "Smart Desk",
    "熄屏书桌": "Dark Desk",
    "盆栽绿植": "Potted Plant",
    "送餐机器人": "Meal Bot",
    "停摆的机器人": "Stalled Robot",
    "窗缝钻进一阵发凉的晨风，屋里冷得发静。去阳台和玄关看看。": "A cool dawn draft slips through the window crack. The room is dead quiet. Check the balcony and entryway.",
    "……灯怎么闪了？电源——": "...Why are the lights flickering? The power—",
    "第二幕 · 停摆第四天": "ACT II · DAY 4 OFFLINE",
    "整整九十六个小时。没有电，没有网，玻璃窗外再也没响起过配送无人机的嗡声。": "Ninety-six hours straight. No power, no network, no hum of delivery drones outside the glass.",
    "头两天靠最后两盒代餐糊弄过去，昨晚连盒底沾的那点残粉都兑着凉水喝干了。": "The last two ration packs carried you through day two; last night you rinsed the dust from the bottom with cold water.",
    "屋里彻底安静下来。现在，每件事都得靠自己的手。": "The apartment has gone completely still. From here on, everything happens by hand.",
    "电机轻响一声，窗帘滑到两侧。模拟晴空亮起来，亮度刚好不刺眼。": "Motors whirr softly as the drapes part. The simulated sky brightens—calibrated just shy of glare.",
    "送餐机无声滑到脚边，温热代餐按昨夜睡眠数据配好了克数。": "The meal bot glides to your feet, portioning warm slurry to match last night's sleep metrics.",
    "日程条跳出一行绿字：今日无须外出，一切由云端照常代办。": "A green line blinks on the feed: No outings required today. Cloud services handling all tasks.",
    "胃里空得发慌，躺下也睡不踏实，去厨房弄口热的吧。（再点一次床也能硬睡）": "Your stomach aches too much to sleep well—try making something hot in the kitchen. (Click the bed again to sleep anyway.)",
    "停摆第五天 · 清晨": "DAY 5 OFFLINE · DAWN",
    "六点半。窗玻璃泛出一点发灰的亮色，屋里的指示灯依然全黑着。": "6:30 AM. Pale gray light touches the panes, while every status LED indoors remains dead.",
    "不能再等信号恢复了。今天得想办法走出这栋楼。": "You can't wait for the signal to return. Today, you find a way out of this building.",
    "天都透亮了，再赖在床上也等不来电。": "It's already light out. Lying here won't bring the power back.",
    "床头灯把墙照得暖黄。抽屉深处压着只落灰的老手电，平常根本用不着。": "The bedside lamp casts a warm glow. Deep in the drawer sits a dusty old flashlight you never needed.",
    "抽屉里摸出那只铝合金手电，滚花筒身凉冰冰的。咔哒按响尾键，白光一下扎进暗处。": "Your fingers close around cold knurled aluminum. Click—a sharp white beam cuts into the dark.",
    "抽屉里空了，指尖蹭过底板，只沾起一层细灰。": "The drawer is empty; your fingertips pick up only a thin coat of dust.",

    // ==================== 窗帘微交互（mi_curtain.js） ====================
    "电机没动静。你攥住拉绳往外一拽，窗帘哗啦滑开，冷月光铺了一地。": "The motor is dead. You grip the cord and pull—the curtains rasp open, spilling cold moonlight across the floor.",
    "够不着拉绳，得再走近窗边两步。": "Can't reach the pull cord—step closer to the window.",

    // ==================== 客厨厅场景（SceneLivingKitchen） ====================
    "阳台玻璃门": "Balcony Glass Door",
    "玄关门": "Entryway Door",
    "扫地机器人（底仓已空）": "Robot Vacuum (Empty Bay)",
    "扫地机器人": "Robot Vacuum",
    "旧收音机（96.4 MHz）": "Old Radio (96.4 MHz)",
    "旧收音机": "Old Radio",
    "厨房抽屉": "Kitchen Drawer",
    "厨房抽屉（略微卡住）": "Kitchen Drawer (Sticking)",
    "便携炉灶（食材已用完）": "Portable Stove (Out of Cans)",
    "便携炉灶": "Portable Stove",
    "杂物架（有东西反光）": "Utility Rack (Something Glinting)",
    "杂物架": "Utility Rack",
    "落灰的旧书架": "Dusty Bookshelf",
    "黑屏巨幕电视": "Dead Wall TV",
    "瘫痪语音音箱": "Silent Smart Speaker",
    "积灰 VR 头显": "Dusty VR Headset",
    "停电智能冰箱": "Dead Smart Fridge",
    "感应水龙头": "Sensor Faucet",
    "餐桌与旧外卖盒": "Dining Table & Old Takeout",
    "底盖滑在一边，电池槽空着，只剩两根松垮的铜片。": "The bottom hatch hangs open—the bay is empty save for two loose copper springs.",
    "96.4 MHz 还在夹着电流声循环：‘电网与云端暂未恢复，请住户节约余水，天亮走楼梯去南门绿地登记……’": "96.4 MHz crackles on a loop: 'Grid and cloud remain offline. Conserve water. Take the stairs at dawn and check in at South Gate Lawn...'",
    "收音机刚静下来，右上角阳台玻璃那边忽然响起几声很轻的叩击……": "Just as the radio quiets, soft taps sound against the balcony glass to the upper right...",
    "旋钮拧到底也没声响，电池仓空着。客厅里那些歇菜的家电，说不定还能抠出电池。": "The dial spins silently—no battery inside. One of the dead gadgets in the living room might still hold one.",
    "拉开卡涩的抽屉，最里头压着把老式开罐器和一盒没受潮的火柴。": "You yank the sticking drawer free. Tucked in the back: an old manual can opener and a dry box of matches.",
    "里头只剩几把塑料勺、半卷保鲜膜，还有几根干硬的橡皮筋。": "Only a few plastic spoons, half a roll of cling wrap, and some brittle rubber bands left.",
    "灶台还留着点余温。橱柜里翻出来的两罐老罐头，已经全用光了。": "The burner is still faintly warm. Both old cans from the cupboard are gone now.",
    "两罐落灰的铁皮罐头摆在灶边，拉环早就锈没了。得先翻出开罐器和火柴。": "Two dusty tin cans sit by the burner, their pull-tabs rusted off. You'll need a can opener and matches first.",
    "旧快递箱摞得歪歪斜斜，木板缝里卡着枚发亮的老硬币，眼下还用不着。": "Old delivery boxes lean in stacks. A shiny old coin is wedged in a slat—no need for it right now.",
    "从铁架缝里抠出那枚旧硬币，边齿还挺利，拿来当撬片兴许凑合。": "You pry the thick coin out of the rack seam. The milled edge is sturdy enough to work as a makeshift lever.",
    "铁架落了层薄灰，压扁的牛皮纸箱和空玻璃瓶叠在一块。": "Thin dust coats the metal rack, stacked with flattened cartons and empty glass bottles.",
    "冰箱里早没了冷气，封条滴着浑水。加上橱柜底那两罐旧罐头，家里就剩最后两顿。": "The fridge lost its chill days ago; murky water beads on the seal. With the two old cans below, that leaves two meals total.",

    // ==================== 做饭微交互（mi_cooking.js） ====================
    "手动开罐与加热": "Manual Can Opening & Heating",
    "按住鼠标绕罐头边缘旋转一圈开罐，再划燃火柴点燃炉火": "Hold and trace around the can rim to open it, then strike a match to light the stove",
    "热罐头饭已做好": "Warm Meal Ready",
    "拖动火柴擦过左侧磷纸点火，再触碰右侧炉头加热": "Drag the match across the striker strip on the left, then touch the burner on the right",
    "锅边滋滋响着，白雾直往脸上扑，咸香一下漫满了安静的厨房。": "The pot sizzles, warm steam rises to your face, and savory aroma fills the quiet kitchen.",
    "炉火已点燃，正在加热罐头……": "Flame lit—heating the can...",
    "✓ 1. 手动开罐": "✓ 1. Open Can",
    "● 1. 手动开罐": "● 1. Open Can",
    "✓ 2. 点火加热": "✓ 2. Light & Heat",
    "● 2. 点火加热": "● 2. Light & Heat",
    "罐盖已掀开！": "Lid Opened!",
    "安全火柴": "Safety Matches",
    "↕ 划过此处": "↕ Strike Here",
    "加热完成！": "Heated!",
    "正在加热……": "Heating...",
    "将燃着的火柴移到炉头点火": "Bring the lit match to the burner",
    "便携卡式炉 · 未点火": "Portable Stove · Unlit",

    // ==================== 电池与收音机微交互（mi_radio.js） ====================
    "扫地机器人 · 拆解电池仓": "Robot Vacuum · Battery Bay",
    "向右滑开底盖，点击取出里面的备用电池": "Slide the hatch right, then click to remove the battery",
    "已取出旧电池": "Old Battery Removed",
    "底仓弹簧还绷得挺紧，抠出一节沉甸甸的旧电池，应该还有余电。": "The spring still bites tight. You pop out a heavy old cell—should still have some juice left.",
    "电池仓已空": "Battery Bay Empty",
    "向右滑开 →": "Slide Right →",
    "↓ 点击取出旧电池": "↓ Click to Take Battery",
    "旧收音机 · 手动调频": "Old Radio · Manual Tuning",
    "装入电池后，左右拖动调频旋钮寻找清晰信号": "Insert the battery, then drag the tuning dial left or right for a clear signal",
    "已锁定应急广播 · 96.4 MHz": "Locked Emergency Broadcast · 96.4 MHz",
    "……滋……城区应急短波……主干电网与云端节点已断满九十六小时，暂未接到恢复通知……请高层住户熄灭明火、节约余水，天亮走步行楼梯，到南门绿地互助点登记……": "...kshhh... City emergency shortwave... Main grid and cloud nodes offline ninety-six hours, no restoration ETA... High-rise residents: extinguish open flames, conserve water, take the stairs at dawn to register at South Gate Lawn aid point...",
    "口袋里没电池，客厅那些停摆的家电里兴许能拆出一节。": "No batteries on you. Maybe one of the dead appliances in the living room still has one.",
    "先点左侧电池槽，把旧电池装进去。": "Click the battery slot on the left to load the old battery first.",
    "电池仓 (1.5V)": "Battery Slot (1.5V)",
    "点击装入": "Click to Load",
    "缺少电池": "No Battery",
    "[ 旧电池 ×1 ]": "[ Old Battery ×1 ]",
    "需拆解寻找": "Salvage Needed",
    "已通电": "Powered",
    "● 应急广播 · 96.4 MHz": "● Emergency · 96.4 MHz",
    "— 无电源信号 —": "— NO POWER —",

    // ==================== 阳台场景（SceneBalcony） ====================
    "返回客厨厅": "Back to Living Room",
    "邻居隔板与垂吊篮": "Partition & Hanging Basket",
    "垂吊篮（留有工具与纸条）": "Hanging Basket (Tool & Note)",
    "空垂吊篮": "Empty Hanging Basket",
    "邻居隔板": "Neighbor's Partition",
    "垂吊篮（已送出热食）": "Hanging Basket (Meal Sent)",
    "晨雾中的城市天际线": "City Skyline in Dawn Mist",
    "熄灭的城市天际线": "Darkened City Skyline",
    "静止的空调外机": "Still AC Unit",
    "晾衣架上的旧衬衫": "Old Shirt on Drying Rack",
    "隔板那头先是两声压得很低的干咳：‘小伙子，在家吗？自动送餐和床头呼叫器断了四天了……我屋里实在没嚼的了，你那儿……方便匀一口热的吗？’": "Two hushed dry coughs come from beyond the divider: 'Son, you in there? Auto-meals and my call button have been dead four days... I've run completely dry. Any chance you could spare a bite of something warm?'",
    "空竹篮挂在麻绳底端，被晨风吹得轻轻打转。": "The empty wicker basket sways gently on its hemp cord in the morning breeze.",
    "隔板那头静悄悄的，垂下来的麻绳已经收了回去。": "All is quiet behind the partition; the hemp rope has been pulled back up.",
    "隔板那边传来轻轻放碗的声响，老人低声念叨了句‘趁热喝一口’，屋里慢慢静了下去。": "The soft clink of a bowl sounds past the wall. The old man murmurs, 'Drink it while it's hot,' and quiet settles back in.",
    "你把烫手的罐头放进篮子，麻绳一紧，慢慢收了上去。隔板那头长舒一口气：‘哎哟，还冒着热气……谢谢你啊孩子。’": "You set the piping-hot can in the basket. The rope pulls taut and rises slowly. A long exhale drifts over the divider: 'Oh, still steaming... thank you, kid.'",

    // ==================== 玄关与门锁（SceneEntryway & mi_smartlock.js） ====================
    "玄关门垫（已掀开）": "Doormat (Turned Back)",
    "玄关门垫": "Entryway Doormat",
    "推开防盗门（走下楼梯）": "Open Front Door (Take Stairs)",
    "入户防盗门（智能锁已断电）": "Front Door (Smart Lock Dead)",
    "智能快递鞋柜": "Smart Parcel Shoebox",
    "黑屏可视对讲机": "Dead Video Intercom",
    "“24H 智能管家”铭牌": "'24H Smart Butler' Plaque",
    "掀开硬邦邦的椰棕门垫，下面压着把发凉的黄铜机械钥匙，齿口沾了点灰。": "You lift the stiff coir doormat. Underneath lies a cold brass mechanical key, dust caught in its teeth.",
    "门垫卷在一边，地砖上留着一道浅灰印。": "The doormat sits rolled aside, leaving a pale dusty outline on the tile.",
    "门外轻轻敲了两下——‘小伙子，锁拧开啦？不急，我提了盏手电在楼梯口等你，天黑路滑，咱们一块儿往下走。’": "Two light knocks sound outside—'Got the lock open, kid? No rush. I've got a lantern by the stairwell—it's dark and slick, let's head down together.'",
    "厚重的防盗门松出一道缝，楼道里的凉风混着灰尘味钻了进来。再推一把就能出门。": "The heavy security door cracks ajar, letting in cool dusty air from the hall. One more push and you're out.",
    "第三幕 · 下楼": "ACT III · GOING DOWN",
    "电梯早就黑着屏停在井道里。": "The elevator died inside its shaft days ago.",
    "十二层水泥台阶，只能扶着冰凉的铁栏杆，一步一步踩下去。": "Twelve flights of bare concrete—just a cold iron rail and one step at a time.",
    "第三幕 · 门外": "ACT III · OUTSIDE",
    "防盗门吱呀一声推开。没有提示音，先迎上来的是带着青草味的凉风。": "The heavy door creaks open. No chime—only cool wind carrying the scent of grass.",
    "厚重的防盗门吱呀推开，带着凉意的晨风迎面灌了进来。": "The security door swings wide with a groan, and crisp morning air rushes in.",
    "智能门锁 · 应急手动开锁": "Smart Lock · Emergency Manual Override",
    "向上拖动或点击底部应急盖板，尝试撬开机械锁孔": "Drag up or click the bottom emergency cover to expose the keyhole",
    "机械锁舌已弹开": "Deadbolt Retracted",
    "盖子卡得死紧，指甲根本抠不动。去阳台篮子里看看，邻居兴许留了东西。": "The cover is wedged tight—fingernails won't budge it. Check the balcony basket; your neighbor may have left something.",
    "盖子卡得死紧，徒手抠不动。去厨房最右边杂物架翻翻，找枚够厚的旧硬币。": "Stuck fast—bare hands won't pry it. Check the utility rack on the far right of the kitchen for a thick coin.",
    "盖子卡得死紧，指甲根本抠不动。得找把一字螺丝刀，或者一枚够厚的硬币。": "Wedged tight—your nails can't lift it. You'll need a flathead screwdriver or a thick coin.",
    "使用一字螺丝刀：向上拖动或点击底部应急盖板，一次即可撬开": "Flathead Screwdriver: drag up or click the cover to pop it open in one pry",
    "已露出机械钥匙孔：点击钥匙孔或将右侧「备用钥匙」拖入锁芯": "Keyhole exposed: click the cylinder or drag the Spare Key into place",
    "黄铜钥匙孔露出来了——还得找备用钥匙。玄关门垫底下翻过了吗？": "The brass keyhole is open—now for the spare key. Checked under the entryway doormat?",
    "按住钥匙柄，围绕锁芯顺时针旋转 90° 带动机械锁舌弹开": "Hold the key bow and turn 90° clockwise to retract the deadbolt",
    "老人留的一字批头稳稳咬进暗缝，手腕轻轻一别，塑料盖啪地弹了下来。": "The old man's flathead bites clean into the seam. A flick of the wrist—pop—the plastic cap springs off.",
    "塑料盖脆生生弹开，露出底下的黄铜机械钥匙孔。": "The plastic cover snaps free, revealing the brass mechanical keyhole underneath.",
    "硬币边滑了两下，抵着缝隙硬别，塑料盖总算咯嘣一声崩了下来，指肚都勒红了。": "The coin slips twice before biting in; with a sharp crack the cover pops off, leaving your thumb red.",
    "应急盖终于撬下来了，底下藏着个黄铜机械钥匙孔。": "The emergency cover is off at last, revealing the brass keyhole beneath.",
    "黄铜钥匙严丝合缝推进锁芯。顺时针拧转 90°。": "The brass key slides smoothly into the cylinder. Turn 90° clockwise.",
    "咔哒一声沉响，厚重的机械锁舌彻底缩回门框。": "A heavy mechanical clunk—the deadbolt retracts all the way into the door.",
    "锁舌已缩回": "Bolt Retracted",
    "机械锁舌": "Deadbolt",
    "应急锁盖": "Emergency Cap",
    "↑ 向上撬开": "↑ Pry Up",
    "需要撬具": "Need Pry Tool",
    "应急开锁步骤": "Manual Override Steps",
    "已撬开应急锁盖": "Emergency cover removed",
    "持有「一字螺丝刀」：1 次即可撬开": "Flathead Screwdriver: 1 pry",
    "缺少工具（螺丝刀或厚硬币）": "Need screwdriver or thick coin",
    "已插入「备用钥匙」": "Spare Key inserted",
    "持有「备用钥匙」：点击或拖入锁芯": "Spare Key: click or drag into keyhole",
    "缺少「备用钥匙」（检查门垫下）": "Need Spare Key (check under doormat)",
    "锁舌已完全弹开（90°）": "Deadbolt fully retracted (90°)",
    "插入钥匙后顺时针旋转 90°": "Insert key, then turn 90° clockwise",
    "撬开应急锁盖": "Pry Open Cover",
    "插入备用钥匙": "Insert Spare Key",
    "顺时针拧转 90°": "Turn 90° Clockwise",

    // ==================== 步行楼梯（SceneStairwell） ====================
    "推开单元铁门（走向门外）": "Push Iron Lobby Door (Step Outside)",
    "手掌压下冰凉的推杆，最后一道单元铁门沉沉转开。": "Your palm presses the cold crash bar, and the heavy lobby door swings slowly wide.",
    "白亮亮的晨光一下铺满眼前。": "Bright white morning light floods your eyes.",
    "停摆电梯门（离线）": "Dead Elevator Doors (Offline)",
    "按钮按下去毫无回弹，液晶屏黑得像块铁皮，只剩角落一颗离线红点。十二层，走吧。": "The button sinks without a click; the display is dead iron save for one tiny red offline dot. Twelve floors—let's walk.",
    "卡在 8 楼转角的配送机器人": "Delivery Bot Stranded on 8F Landing",
    "4 楼住户门上的手写纸条": "Handwritten Note on 4F Door",
    "电梯门彻底黑了。拧亮手电，水泥井道里只剩自己的脚步回声。": "The elevator is dark. Click on your flashlight—only your own footsteps echo down the concrete shaft.",
    "转角漆黑一片，手电光扫过去，连呼吸声都在墙面间轻轻弹回来。": "The landing is pitch-dark; your beam sweeps bare concrete as even your breathing bounces off the walls.",
    "门缝底漏进一道亮得发白的晨光，隔着厚铁门都能闻到外头的草气。": "A blazing strip of morning slips under the iron door; even through steel you can smell damp grass outside.",
    "老人：慢点走，台阶上全是灰。多亏你昨晚那顿热饭，不然今早我两条腿真打哆嗦。": "Neighbor: Easy on the dust, kid. If not for your hot meal last night, my legs would've been shaking on these steps.",
    "老人：头两天我还坐在藤椅里干等，以为物业换个保险丝就能来电，哪想到一停四天。": "Neighbor: First two days I just sat in my wicker chair waiting for maintenance to flip a breaker. Never figured it'd stay out four days.",
    "老人：瞧这小铁箱——平时在楼道里滴滴叫着催人让路，没了电，连一级台阶都跨不过去。": "Neighbor: Look at this little tin box—always beeping at folks to move aside, and without a charge it can't clear a single step.",
    "老人：听楼下喊话，整个片区的电网和云端一起断了，好几户头两天连智能门锁都打不开。": "Neighbor: Folks downstairs shouted that the whole district's grid and cloud went together. Half the block couldn't even open their smart locks.",
    "老人：402 小两口天没亮就拎着水壶下去了，门上留了条子，说南门草坪搭砖头烧水呢。": "Neighbor: The young couple from 402 went down before sunrise with kettles—left a note saying people built brick stoves on South Lawn to boil water.",
    "老人：哎，膝盖总算熬到头了……瞧门缝底那道光，真亮堂。你先推门吧。": "Neighbor: Whew, my knees made it... look at that light under the door. Go on—you push it open.",

    // ==================== 结局庭院（SceneEnding） ====================
    "推开铁门，风先扑在脸上。没有提示音，只有青草、潮土和树叶沙沙响。": "You push the iron door, and wind meets your face first. No chimes—only grass, damp earth, and rustling leaves.",
    "树荫下的木长椅温热着。隔壁老人拢了拢布袋里的橘子，眯着眼朝你抬了抬手。": "The wooden bench sits warm in the shade. Your neighbor gathers a cloth bag of tangerines and raises a squinting wave.",
    "木长椅空着半边，两只麻雀蹦上晒暖的石阶。远处树冠后头，有人烧起一缕淡白的炊烟。": "Half the bench sits empty; two sparrows hop onto sun-warmed stone. Past the treetops, a thin ribbon of woodsmoke curls skyward.",
    "日子重新落回手里，慢了一点，却真切地热着。": "Life settles back into your own hands—a little slower, unmistakably warm.",
    "ACT III · 门外 / EPILOGUE": "ACT III · OUTSIDE / EPILOGUE",
    "《房间》 · 终": "THE ROOM · FIN",
    "【  返回封面  】": "[  MAIN MENU  ]",

    // ==================== 幕后工坊（SceneDevLab） ====================
    "渲染与光照管线": "Render & Light Pipeline",
    "开关 6-Pass 分层渲染、Y-Sort 排序线、离屏挖洞光罩与 Glitch。": "Toggle 6-Pass rendering, Y-Sort lines, light cutout & Glitch FX.",
    "精灵与色板画廊": "Sprite & Palette Gallery",
    "展示 38 色板、Bayer 抖动与实时切片红框，对比 3×最近邻与线性模糊。": "38-color palette, Bayer dithering, live slicing & 3x nearest vs linear.",
    "面包屑跟随与叙事": "Breadcrumb AI & Narrative",
    "绕柱漫步测试轴分离滑墙与老人 9 步延迟跟随，试看通道 A 气泡。": "Circle pillars to test wall-sliding, 9-step follow & Channel-A bubbles.",
    "WebAudio 程序化合成": "Procedural WebAudio",
    "全作零外部音频文件：点击下方试听拟音，观看墙面像素频谱跃动。": "Zero audio files: audition live WebAudio SFX & watch the spectrum wall.",
    "老人：你看，这条气泡直接绑定了我的 headPos 对象引用，走动时也会稳稳跟着头顶！": "Neighbor: See? This bubble binds directly to my headPos reference—stays locked overhead while I walk!",
    "老人：前面那两个展柱你尽管绕圈走，我的面包屑队列会滞后 9 步平滑拐弯，绝不穿模。": "Neighbor: Loop around those two pillars all you like—my breadcrumb queue lags 9 steps behind and never clips.",
    "老人：通道 A 轻量气泡不锁操作，通道 B 右侧独白栏承载深度叙事——轻重分层很顺手。": "Neighbor: Channel-A bubbles never block movement; Channel-B sidebars hold deep prose—clean separation.",
    "待机监听 · READY": "STANDBY · READY",
    "01 展台：6-Pass 渲染与光照代码逻辑": "Exhibit 01: 6-Pass Render & Lighting Logic",
    "02 展台：享元精灵缓存与切片逻辑": "Exhibit 02: Flyweight Sprite Cache & Slicing",
    "03 展台：面包屑跟随与双通道叙事逻辑": "Exhibit 03: Breadcrumb Follow & Dual Narrative",
    "04 展台：WebAudio 零素材合成管线": "Exhibit 04: Zero-Asset WebAudio Synth Pipeline",
    "像素音频合成台（点击随机试听）": "Pixel Synth Desk (Click for Random SFX)",
    "断电下坠 · blackout": "Blackout Drop · blackout",
    "回声脚步 · step_echo": "Echo Footstep · step_echo",
    "敲玻璃 · knock": "Glass Knock · knock",
    "清晨鸟鸣 · bird": "Morning Bird · bird",
    "机械开锁 · lock_turn": "Mechanical Lock · lock_turn",
    "已停止 BGM 试听 · SILENT": "BGM Preview Stopped · SILENT",
    "已静音 M": "Muted M",
    "静音 M": "Mute M",
    "← 返回封面": "← Cover",
    "Pass1 底图": "Pass1 BG",
    "Y-Sort 排序线": "Y-Sort Lines",
    "像素粒子": "Particles",
    "离屏光照": "Lighting",
    "透视光罩": "Light Mask",
    "⚡ 触发 Glitch": "⚡ Glitch FX",
    "📖 代码逻辑": "📖 Code Notes",
    "缩放模式: 线性模糊": "Scale: Linear Blur",
    "缩放模式: 3×最近邻": "Scale: 3x Nearest",
    "轨迹可视化": "Show Trail",
    "演示气泡(通道A)": "Demo Bubble (Ch.A)",
    "断电下坠": "Blackout",
    "回声脚步": "Echo Step",
    "敲玻璃": "Knock",
    "清晨鸟鸣": "Dawn Bird",
    "机械开锁": "Lock Turn",
    "BGM·室内": "BGM·Indoor",
    "BGM·晨光": "BGM·Dawn",
    "下(0)": "Down(0)",
    "上(1)": "Up(1)",
    "左(2)": "Left(2)",
    "右(3)": "Right(3)",
    "向右走近老人即可激活面包屑延迟跟随": "Walk right toward the neighbor to activate breadcrumb following",
    "WASD 漫步四展区 · 点击展台查看代码逻辑 · ESC 返回或关闭侧栏": "WASD Walk Exhibits · Click Kiosks for Code Notes · ESC Back / Close",
    "断电下坠 · blackout (Sawtooth 锯齿滑降 + 低通)": "Blackout · blackout (Sawtooth sweep + low-pass)",
    "回声脚步 · step_echo (混凝土敲击 + 两级衰减回声)": "Echo Step · step_echo (Concrete tap + 2-tap delay)",
    "敲玻璃 · knock (高 Q 带通双连击)": "Glass Knock · knock (High-Q bandpass taps)",
    "清晨鸟鸣 · bird (2200~3400Hz 正弦指数弯音)": "Morning Bird · bird (2200–3400Hz sine pitch bend)",
    "机械开锁 · lock_turn (金属棘轮脉冲组合)": "Mechanical Lock · lock_turn (Metallic ratchet clicks)",
    "BGM·室内 · act2_indoor (Am/Fmaj7/Dm9/Em7 极简毛毡钢琴 + 0.38s 房混)": "BGM·Indoor · act2_indoor (Am/Fmaj7/Dm9/Em7 felt piano + 0.38s reverb)",
    "BGM·晨光 · ending_dawn (Cmaj9/Fmaj7/Am7/G6 暖调毛毡钢琴 + 晨曦泛音)": "BGM·Dawn · ending_dawn (Cmaj9/Fmaj7/Am7/G6 warm felt piano + dawn harmonics)",
  };

  /** 安全读取初始语言：URL ?lang= > localStorage > 默认 "zh" */
  function detectInitialLang() {
    if (typeof window !== "undefined" && window.location) {
      try {
        const params = new URLSearchParams(window.location.search);
        const q = (params.get("lang") || "").toLowerCase();
        if (q === "en" || q === "zh") return q;
      } catch (_err) {
        // 忽略受限环境异常
      }
    }
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        const saved = (window.localStorage.getItem(STORAGE_KEY) || "").toLowerCase();
        if (saved === "en" || saved === "zh") return saved;
      } catch (_err) {
        // file:// 或隐私模式下安全回退
      }
    }
    return "zh";
  }

  /** 动态模板翻译规则（在精确词典未命中时按序匹配） */
  function translateDynamic(str, tFn) {
    let m;

    // 1. 道具拾取/查看提示：【道具名】也许能在需要的地方派上用场。
    m = str.match(/^【(.+)】也许能在需要的地方派上用场。$/);
    if (m) {
      return "[" + tFn(m[1]) + "] might come in handy where it's needed.";
    }

    // 2. 热点距离/已读拼接标签
    m = str.match(/^(.+) · 走近一点$/);
    if (m) {
      return tFn(m[1]) + " · Move closer";
    }
    m = str.match(/^(.+) · 已观察$/);
    if (m) {
      return tFn(m[1]) + " · Examined";
    }

    // 3. 做饭切口进度 / 收音机信号清晰度
    m = str.match(/^切口进度 (\d+)%$/);
    if (m) {
      return "Cut progress " + m[1] + "%";
    }
    m = str.match(/^信号清晰度 (\d+)%$/);
    if (m) {
      return "Signal clarity " + m[1] + "%";
    }

    // 4. 智能门锁硬币撬动与旋转进度
    m = str.match(/^使用厚硬币：向上拖动或点击底部应急盖板（已撬动 (\d+) \/ 3 次）$/);
    if (m) {
      return "Thick coin: drag up or click the cover (" + m[1] + " / 3 pries)";
    }
    m = str.match(/^硬币边缘打滑，卡在缝里咯吱作响，再加把劲撬……（(\d+) \/ 3）$/);
    if (m) {
      return "The coin slips in the seam—pry harder... (" + m[1] + " / 3)";
    }
    m = str.match(/^持有「厚硬币」：需用力撬 3 次（(\d+)\/3）$/);
    if (m) {
      return "Thick Coin: pry firmly 3 times (" + m[1] + "/3)";
    }
    m = str.match(/^顺时针拧转进度：(\d+)° \/ 90°$/);
    if (m) {
      return "Clockwise turn: " + m[1] + "° / 90°";
    }

    // 5. 幕后工坊动态 HUD 字符串
    m = str.match(/^✦ 幕后工坊 · 当前展区：(.+)$/);
    if (m) {
      return "✦ DEV STUDIO · Zone: " + tFn(m[1]);
    }
    m = str.match(/^· 当前展区：(\S+) (.+)$/);
    if (m) {
      return "· Zone " + m[1] + ": " + tFn(m[2]);
    }
    m = str.match(/^播放 · (.+)$/);
    if (m) {
      return "Playing · " + tFn(m[1]);
    }
    m = str.match(/^示波器状态：(.+)$/);
    if (m) {
      return "Scope: " + tFn(m[1]);
    }
    m = str.match(/^面包屑队列：(\d+) \/ 48 节点 · 滞后步数 k=9 · 实时尾随中$/);
    if (m) {
      return "Breadcrumb queue: " + m[1] + " / 48 nodes · lag k=9 · following";
    }
    if (str.indexOf("实时切片：dir=") === 0) {
      return str
        .replace("实时切片：dir=", "Live slice: dir=")
        .replace("下(0)", "Down(0)")
        .replace("上(1)", "Up(1)")
        .replace("左(2)", "Left(2)")
        .replace("右(3)", "Right(3)");
    }

    // 6. 引擎错误兜底
    m = str.match(/^Engine\.switchScene: 未注册的场景 (.+)$/);
    if (m) {
      return "Engine.switchScene: unregistered scene " + m[1];
    }

    return str;
  }

  const I18N = {
    lang: detectInitialLang(),
    DICT: DICT,
    VOICE_MAP: VOICE_MAP,

    /** 是否为英文模式 */
    isEn() {
      return this.lang === "en";
    },

    /** 获取当前语言代码 ("zh" | "en") */
    getLang() {
      return this.lang;
    },

    /** 同步 HTML lang 属性与页面标题 */
    syncDocument() {
      if (typeof document === "undefined") return;
      if (document.documentElement) {
        document.documentElement.lang = this.isEn() ? "en" : "zh-CN";
      }
      document.title = this.isEn() ? "THE ROOM" : "《房间》";
    },

    /** 设定语言并持久化到 localStorage */
    setLang(nextLang) {
      const normalized = nextLang === "en" ? "en" : "zh";
      this.lang = normalized;
      if (typeof window !== "undefined" && window.localStorage) {
        try {
          window.localStorage.setItem(STORAGE_KEY, normalized);
        } catch (_err) {
          // 忽略不可写存储异常
        }
      }
      this.syncDocument();
      if (G.engine && G.engine.events) {
        G.engine.events.emit("i18n:change", { lang: normalized });
      }
      return this.lang;
    },

    /** 中英文一键切换 */
    toggle() {
      return this.setLang(this.isEn() ? "zh" : "en");
    },

    /** 声部标签映射（中文原样返回，英文返回全大写声部名） */
    voiceLabel(zhVoice) {
      if (!this.isEn()) return zhVoice;
      return VOICE_MAP[zhVoice] || zhVoice;
    },

    /**
     * 核心翻译入口
     * - lang === "zh" 时原样透传（零开销、零风险）
     * - lang === "en" 时先查 DICT 精确匹配，再查动态模板规则
     * @param {string} str
     * @returns {string}
     */
    t(str) {
      if (typeof str !== "string" || !str || this.lang !== "en") {
        return str;
      }
      if (Object.prototype.hasOwnProperty.call(DICT, str)) {
        return DICT[str];
      }
      return translateDynamic(str, (sub) => this.t(sub));
    },
  };

  // 加载脚本时即刻同步文档标题与 lang 属性
  I18N.syncDocument();

  G.I18N = I18N;
})(window.G = window.G || {});
