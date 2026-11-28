/* ============================================================
   06_scenes/lore_data_en.js
   English literary observation monologue bank (G.LORE_DATA_EN)
   - 100% structural parity with G.LORE_DATA (23 story + 4 DevLab entries)
   - Canonical voice keys ("寂静" | "习惯" | "记忆" | "躯体" | "渲染" | "精灵" | "算法" | "音频")
     are preserved for G.CONFIG.VOICES color lookup; display labels come from G.I18N.voiceLabel().
   ============================================================ */
(function (G) {
  "use strict";

  G.LORE_DATA_EN = {
    bedroom_clock: {
      title: "Quartz Wall Clock",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "You almost never look up at it. Your wristband buzzes on the hour, milliseconds tick in the corner of your monitor, and even the ceiling bevel casts a faint cyan readout. Time is plastered across every surface of the room.",
          },
          {
            voice: "记忆",
            text: "The landlord left this cheap plastic clock on its nail the day you moved in. A thin film of haze clouds the inside of the glass, and it runs two and a half minutes behind network time. Dragging a stool over to adjust it always felt like too much trouble.",
          },
        ],
        power_off: [
          {
            voice: "寂静",
            text: "Tick. Tick. Tick. With the fresh-air vent dead and the bedside purifier's low hum gone, a single AA battery inside a plastic shell pulls the entire bedroom into one quiet tap per second.",
          },
          {
            voice: "习惯",
            text: "You still raise your left wrist without thinking. The glass gleams flat black; nothing wakes. When your eyes drift back to the wall, the red second hand hops past the six, shivers once, and settles.",
          },
          {
            voice: "记忆",
            text: "Summer blackouts when you were a kid—your grandmother's wall clock sounded just like this. A palm-leaf fan stirred the mosquito net, and with every tick of the needle, the cicadas under the eaves seemed to draw a breath.",
          },
          {
            voice: "躯体",
            text: "You stand watching the face for a dozen seconds until your pulse quietly falls into step with the beat. The tightness in your throat eases a little.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Pale morning light slices across the clear cover, catching a neat ring of dust inside the plastic bezel. The second hand keeps moving, though its click sounds softer than it did in the dark.",
          },
          {
            voice: "记忆",
            text: "Still two and a half minutes slow. With no other clock running in the apartment, slow doesn't really mean much anymore.",
          },
        ],
      },
    },

    bedroom_robot: {
      title: "Meal Delivery Bot",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "A squat white shell with two curved teal arcs glowing across its faceplate. Breakfast always pulls up by your slippers before you finish brushing your teeth—oat slurry at sixty-five degrees in a sealed cup, casters hushed to a whisper over the carpet.",
          },
          {
            voice: "躯体",
            text: "You never have to wonder what to eat, or whether the milk is half-full or gone. Before your stomach can so much as murmur, the tray has already glided to the edge of the bed.",
          },
        ],
        power_off: [
          {
            voice: "寂静",
            text: "Stalled dead center on the floorboards, its front caster cocked at an awkward angle, as if someone pulled the mainspring out from behind. A dry ring of chalky meal powder crusts the tray recess, flaking under a fingernail.",
          },
          {
            voice: "习惯",
            text: "As you walk past, your toes sidestep half a pace on their own. Two years of sharing the floor with a silent white cylinder taught your feet to yield without looking.",
          },
          {
            voice: "躯体",
            text: "You crouch and push against its flank. The locked motor is unexpectedly heavy, the casing stone-cold, giving off that faint scorched smell of vents cooled down for good. Nudge it with your shoe and it won't budge a millimeter.",
          },
        ],
      },
    },

    bedroom_plant: {
      title: "Self-Watering Plant",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "A silver moisture probe sticks into the rim of the clay pot, its thin hose tucked neatly behind the baseboard. Every Wednesday afternoon the micro-pump draws for three quiet seconds, keeping the leaves glossy as if freshly wiped.",
          },
          {
            voice: "寂静",
            text: "It has lived two meters from your bed and sent up three sets of new shoots. You still don't know what species it is, and you've never once lifted the pot.",
          },
        ],
        power_off: [
          {
            voice: "躯体",
            text: "You press an index finger into the soil. It's baked hard as a clay biscuit; dry, pale grit packs under your nail and rubs chalky between your fingertips.",
          },
          {
            voice: "寂静",
            text: "The two outermost leaves have curled into brittle yellow edges, tips drooping over the rim beside the limp white drip line. The plastic probe still leans in the dirt, its status LED long dead.",
          },
          {
            voice: "记忆",
            text: "Property management left it as a move-in gift. The card promised \"Zero upkeep, zero effort.\" You set it in the corner and went two full years without pouring it a single glass of water.",
          },
        ],
      },
    },

    bedroom_wardrobe: {
      title: "Old Wardrobe",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "Pull the door back and a neat row of slate-blue and brown loungewear hangs at even intervals. Most days never take you past the unit door—as long as it's loose, doesn't pill, and comes out of the dryer wrinkle-free, it does the job.",
          },
          {
            voice: "记忆",
            text: "Wedged at the very back is a heavy teal trench coat, tilting its hanger sideways, two frayed cotton threads curling off the collar.",
          },
        ],
        power_off: [
          {
            voice: "躯体",
            text: "Opening the door lets out a close wave of mothballs and old cotton. In the dark your hand trails down the row of hangers—slick synthetic jerseys slipping past your knuckles until you meet stiff, coarse canvas at the back.",
          },
          {
            voice: "记忆",
            text: "In the coat's right pocket sits half a crumpled paper subway ticket, edges fuzzy, the ink half-rubbed away. From two winters ago, when you took the train south to get a watch repaired. Freezing rain outside the station; you stood under the eaves shaking droplets off your sleeves.",
          },
          {
            voice: "习惯",
            text: "You smooth the stub between your fingers and tuck it back into the pocket. When the door swings shut, the hinge gives a small dry creak—something the ventilation and ambient playlists used to swallow whole.",
          },
        ],
      },
    },

    bedroom_poster: {
      title: "Framed Landscape",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "A sunset valley printed on matte art paper. With the motorized blackout blinds fixed at a third open year-round, this hand-sized print is mostly how you remember what color a clear evening is supposed to be.",
          },
          {
            voice: "寂静",
            text: "The clouds never drift. That strip of glare along the ridge has been stuck at five-thirty for three years.",
          },
        ],
        power_off: [
          {
            voice: "寂静",
            text: "With the room gone dark, the burnt-orange ridges flatten into dull slate brown. The acrylic pane throws back the silhouette of your shoulder raising the flashlight, a pale smear sliding along the bevel.",
          },
          {
            voice: "记忆",
            text: "Lean in close and you catch a tiny catalog number in the lower right corner—part of an online \"model apartment\" bundle. Three years on your wall, and you never once looked up whether the valley is real.",
          },
          {
            voice: "躯体",
            text: "Your knuckles brush the cold wood frame and pick up a ribbon of loose dust. You shake your hand out and glance over at the heavy blackout curtains.",
          },
        ],
      },
    },

    bedroom_desk: {
      title: "Smart Desk",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "The ultrawide screen washes the desk in a steady pale cyan. Schedule blocks stack on the left; indoor humidity and nutrient bars tick on the right; even the wireless charger's green dot breathes in a measured rhythm.",
          },
          {
            voice: "躯体",
            text: "The chair meets your lower back at the exact right curve. Sit down, rest your wrists on the pad, and a whole day slides past without even nudging you to stand up for a glass of water.",
          },
        ],
        power_off: [
          {
            voice: "寂静",
            text: "The twenty-seven-inch curved panel is black all the way through; even the red standby dot that used to bother you at night is dead. A mug ring on the laminate has dried into a chalky white mineral halo.",
          },
          {
            voice: "习惯",
            text: "Your right hand reaches out on autopilot. Your thumb finds the power button under the bezel, presses twice, then taps the spacebar. The mechanical switch gives a hollow clack; the glass stays dark.",
          },
          {
            voice: "记忆",
            text: "You stare at your dim reflection in the dead screen for a few seconds. The last time you sat here with no tabs open was probably your first night in the flat, waiting on the fiber technician.",
          },
          {
            voice: "躯体",
            text: "The brushed aluminum monitor arm bites cold against your wrist. You pull your hand back and wipe your knuckles on your trousers.",
          },
        ],
      },
    },

    bedroom_bed: {
      title: "Smart Sleep Bed",
      variants: {
        power_on: [
          {
            voice: "习惯",
            text: "The mattress pressure array scored you a 92 last night: deep sleep on target, four turns, recommended morning hydration 300 ml warm water. Every metric sits comfortably in the green.",
          },
          {
            voice: "躯体",
            text: "The report insists you slept deeply. Still, when you throw back the duvet, a clammy film clings to the back of your neck and your tongue feels dry.",
          },
        ],
        power_off: [
          {
            voice: "躯体",
            text: "The hydronic warming tubes went cold days ago. Press a palm into the sheet and all that pushes back is honest cotton batting and steel springs. A shallow dent from last night still holds on the edge of the pillow.",
          },
          {
            voice: "习惯",
            text: "The white-noise dial on the headboard spins freely—no synthetic rain, no coastal wind. It hits you that you haven't shut your eyes in a truly dark, truly silent room in two years.",
          },
          {
            voice: "寂静",
            text: "Your stomach still carries a dull hollow ache. Search the flat first, get something warm inside you, then come back and lie down.",
          },
        ],
        day2_morning: [
          {
            voice: "躯体",
            text: "A pocket of warmth still lingers under the quilt, its cotton weight heavier on your shoulders than usual. No white noise, no timed vibration alarm—and somehow you slept straight through until dawn.",
          },
          {
            voice: "记忆",
            text: "Just before waking you dreamed of steam billowing off a street-corner bun steamer. You open your eyes to the faint salty trace of last night's tinned soup still on your palate.",
          },
        ],
      },
    },

    // ==================== Living & Kitchen ====================

    lk_tv: {
      title: "Dead Wall TV",
      variants: {
        power_off: [
          {
            voice: "寂静",
            text: "Sixty-five inches of glass spanning half the wall, now reduced to a slab of dark slate mirror. At an angle it reflects half your torso holding the flashlight and the empty sofa back behind you.",
          },
          {
            voice: "习惯",
            text: "The remote sits right where you left it on the coffee table. You aim and press the red power button twice, thumb finding the raised dots on the volume rocker by memory, head tilted slightly for the startup chime.",
          },
          {
            voice: "记忆",
            text: "Even when you weren't watching, you kept documentaries or looped rain playing in the background. As long as something flickered and someone was talking, the living room didn't feel quite so large.",
          },
          {
            voice: "躯体",
            text: "The rubberized back of the remote has gone tacky—the batteries were overdue anyway. You set it back down; the sharp clink against glass carries an unnerving distance through the quiet room.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Low morning light rakes across the black glass, laying bare a coat of fine dust and old streak marks from a damp cloth. A small tuft of lint sits curled in the cable channel beneath.",
          },
          {
            voice: "习惯",
            text: "Walking past the sofa, you don't even glance at it. Turned off, the room doesn't seem half as empty as you thought.",
          },
        ],
      },
    },

    lk_fridge: {
      title: "Dead Smart Fridge",
      variants: {
        power_off: [
          {
            voice: "寂静",
            text: "The compressor gave out days ago. A cold ribbon of condensation has leaked past the rubber gasket and crept half a foot down the floorboard seam. The inventory touchscreen in the center of the door is dead charcoal.",
          },
          {
            voice: "躯体",
            text: "The handle yields with less suction than usual, releasing a close wave of damp air and turning sourness. Two cartons of oat milk on the top shelf have swollen tight; cloudy beads cling inside the salad tub over wilted brown leaves.",
          },
          {
            voice: "习惯",
            text: "Every midnight it used to tally your shelves and place a cold-chain order before the milk ran dry. You always assumed the fridge was full—never once doing the math on how many hours it could hold without power.",
          },
          {
            voice: "记忆",
            text: "Crouching to the bottom shelf, you find two old tin cans wedged against the back rail—cart-filler from some half-forgotten bulk order, beaded with cool sweat. At least tin doesn't care about temperature.",
          },
        ],
        day2_morning: [
          {
            voice: "躯体",
            text: "The puddle by the kickplate has spread another handspan since last night, slick underfoot. You tear off two paper towels and drop them along the seam to soak it up.",
          },
          {
            voice: "寂静",
            text: "The sour smell is seeping right through the gasket now. Once you figure out what's going on outside, clearing out those spoiled ration trays is job one.",
          },
        ],
      },
    },

    lk_speaker: {
      title: "Silent Smart Speaker",
      variants: {
        power_off: [
          {
            voice: "寂静",
            text: "The fabric cylinder sits mute on the sideboard, its top ring of spinning cyan light completely extinguished. The woven mesh feels coarse under your fingers, fine lint caught in its pores.",
          },
          {
            voice: "习惯",
            text: "At dusk yesterday you blurted half the wake word before catching yourself and swallowing the rest. The silence afterward felt almost embarrassing—not even an echo bothered to answer.",
          },
          {
            voice: "记忆",
            text: "Lights off, close the blinds, what's the weather tomorrow, which building is my parcel in. For two years, most of the words you spoke aloud inside these walls were addressed to this cylinder.",
          },
        ],
        day2_morning: [
          {
            voice: "记忆",
            text: "You nudge the crooked cylinder back into alignment; its rubber base drags with a soft rasp against the wood. You used to think it felt like company—now it just feels like you spent two years talking to the air.",
          },
          {
            voice: "寂静",
            text: "In morning daylight the fabric looks plain gray. With it quiet, the room actually feels cleaner.",
          },
        ],
      },
    },

    lk_vr: {
      title: "Dusty VR Headset",
      variants: {
        power_off: [
          {
            voice: "躯体",
            text: "The elastic strap has gone stiff, and the foam face cushion feels faintly clammy, carrying the closed-up smell of stale rubber. A layer of dust rests on the glossy visor; one swipe of your thumb leaves a bright track.",
          },
          {
            voice: "记忆",
            text: "Last month you wore it to a simulated alpine ridge on a Sunday afternoon—pine wind roaring in the headphones while your bare toes stayed planted on climate-controlled carpet. When you pulled it off, a red ring stayed around your eyes and your nose bridge ached for half an hour.",
          },
          {
            voice: "寂静",
            text: "Battery drained, the two thick lenses sit deep and dark in their sockets like a pair of shut eyes. The tether droops slack over the shelf edge, its plug dangling in midair.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Early light slants through the balcony glass and draws a thin white highlight across the curved visor. Tucked in the corner of the side table, it looks smaller than it did last night.",
          },
          {
            voice: "躯体",
            text: "You leave it untouched. It's nice not having foam pressed against your cheekbones.",
          },
        ],
      },
    },

    lk_sink: {
      title: "Sensor Faucet",
      variants: {
        power_off: [
          {
            voice: "习惯",
            text: "You step up to the basin and pass both hands under the spout, wait two seconds, then wave closer to the dark red sensor window. Standing there gesturing at empty air feels absurd enough to make you laugh.",
          },
          {
            voice: "寂静",
            text: "The sleek stainless neck is seamless—no lever, no knob, no manual valve to twist. Only a single cold drop trapped in the aerator lets go in its own time and hits the steel basin with a sharp plink.",
          },
          {
            voice: "躯体",
            text: "Remembering the potting grit and fridge condensation still on your fingers, you wipe your hands on your hem instead. The stainless rim is icy, ringed with a faint crust of white scale.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "The sink is bone-dry now, its brushed bottom reflecting the gray-green sky beyond the balcony door. Two dried tea specks cling inside the drain strainer from days ago.",
          },
          {
            voice: "躯体",
            text: "Good thing a few sealed bottles of mineral water were stashed under the cabinet. Half a capful to rinse your mouth this morning—rationed carefully, they'll stretch two days.",
          },
        ],
      },
    },

    lk_dining_table: {
      title: "Dining Table & Old Takeout",
      variants: {
        power_off: [
          {
            voice: "记忆",
            text: "On the corner sits the last ration tray a delivery drone dropped into the balcony locker four days ago. Half-peeled film curls back from the rim—\"CloudNest Contactless Meals\"—over two hardened streaks of sauce.",
          },
          {
            voice: "习惯",
            text: "Normally you'd drop it straight into the waste compactor chute and erase every trace in fifteen minutes. With the chute locked shut, an empty tray has lingered on your table for the first time.",
          },
          {
            voice: "躯体",
            text: "Your stomach gives another hollow tug. Pre-packed trays aren't getting you through tonight. If you want something hot, you'll have to pry open tin, strike a flame, and stand by the pot until it bubbles.",
          },
        ],
        day2_morning: [
          {
            voice: "躯体",
            text: "The crushed plastic tray sits shoved to the edge of the wood. Right in the center of the table is a pale heat ring from last night's bowl, beside a metal spoon wiped clean with paper as best you could.",
          },
          {
            voice: "记忆",
            text: "Sitting here last night over that slightly scorched tin of stew, you ate slower than any meal in the past six months.",
          },
        ],
      },
    },

    lk_bookshelf: {
      title: "Dusty Bookshelf",
      variants: {
        power_off: [
          {
            voice: "记忆",
            text: "Three timber shelves packed tight with paperbacks, back-issue magazines, and kraft file boxes. Sun-faded spines of uneven shades; laid flat on the top shelf is a dog-eared cookbook tossed into a moving box years ago.",
          },
          {
            voice: "习惯",
            text: "Once tablets and audiobooks got good enough, you stopped pulling these heavy paper bricks off the shelf. Still, they made a respectable backdrop whenever relatives called on video.",
          },
          {
            voice: "躯体",
            text: "Your fingertips brush the cloth spine of an old dictionary—coarse linen weave against your skin, carrying the dry scent of aged paper. Under the angled flashlight beam, every yellowed page sits solid and real.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Morning light slants in along the uneven ridge of book spines, picking out a pale film of dust along the wooden lip.",
          },
          {
            voice: "记忆",
            text: "Sticking out of that old cookbook on top is half a handwritten bookmark—your mother's pickled radish recipe, if you remember right. Pull it down and read it once you get back upstairs.",
          },
        ],
      },
    },

    // ==================== Balcony ====================

    balcony_skyline: {
      title: "Darkened City Skyline",
      variants: {
        power_off: [
          {
            voice: "寂静",
            text: "The whole district is dark. The office facades, elevated highway lamps, and rooftop beacons that usually stain the night sky yellow are gone, leaving only a jagged sawtooth of deep blue towers pressed silently against the horizon.",
          },
          {
            voice: "躯体",
            text: "You lay both hands on the iron railing. The painted metal bites cold until your palms pick up a thin sheen of night dew. Twelve stories up, the wind hits straight on and flattens your collar against your neck.",
          },
          {
            voice: "记忆",
            text: "You look up and catch yourself—there are stars. Three years in this tower, and for the first time you don't have to drive out past the ring road to count the pale points of the Big Dipper overhead.",
          },
          {
            voice: "寂静",
            text: "Across two blocks of blacked-out apartments, three or four tiny squares glow warm amber. Not fluorescents—the light trembles slightly. Candles, or someone standing by a window with a flashlight.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Pale blue-gray mist hangs between the towers while a thin ribbon of gold breaks under the eastern clouds. No rush-hour roar from the avenues—only two distant sparrows calling so clearly they might be at your ear.",
          },
          {
            voice: "记忆",
            text: "Looking down past the rail, you spot three or four people with backpacks walking along the courtyard path toward the South Gate. Unhurried steps, pausing now and then to call out to one another.",
          },
        ],
      },
    },

    balcony_ac: {
      title: "Still AC Unit",
      variants: {
        power_off: [
          {
            voice: "寂静",
            text: "Behind the metal grille, three black fan blades hang dead still. Summer or winter, dozens of compressors along this facade usually thrummed in unison—you could feel the faint buzz right through the railing.",
          },
          {
            voice: "躯体",
            text: "Now night wind slips straight through the idle louvers with a thin whisper. Goosebumps prickle along your forearms, yet your head feels sharper than it ever did inside twenty-four-degree climate control.",
          },
          {
            voice: "记忆",
            text: "A few dry sycamore leaves have blown into the sheet-metal casing. With the machines stopped, little stray things that made it up to the twelfth floor suddenly stand out.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Fine cold dew coats the top casing; beads trickle down the rusted screw heads and tap one by one onto the balcony tiles.",
          },
          {
            voice: "躯体",
            text: "You hold the back of your hand near the vent—no stale exhaust heat, only clean cool air drifting off the high-rise breeze.",
          },
        ],
      },
    },

    balcony_rack: {
      title: "Old Shirt on Drying Rack",
      variants: {
        power_off: [
          {
            voice: "躯体",
            text: "Gusts roll across the balcony, lifting the hem of the pale gray cotton shirt and snapping it back against the aluminum bar with a steady slap.",
          },
          {
            voice: "记忆",
            text: "Before the washer-dryer died, you'd almost forgotten what line-dried fabric feels like—stiff cuffs, creased collar, smelling faintly of damp night air and plain soap.",
          },
          {
            voice: "习惯",
            text: "You tug the hem and find it still slightly damp. One tap of \"90-Min Gentle Dry\" used to put it straight on your back; tonight it waits on the wind.",
          },
        ],
        day2_morning: [
          {
            voice: "躯体",
            text: "Dry all the way through now—cool, crisp cotton swaying gently in the dawn breeze. Lean close and it smells purely of open air.",
          },
          {
            voice: "寂静",
            text: "A puff of wind nudges the wire hook two centimeters inward, drawing a tiny bright scrape along the alloy rod.",
          },
        ],
      },
    },

    balcony_neighbor_note: {
      title: "Neighbor's Note",
      variants: {
        power_off: [
          {
            voice: "记忆",
            text: "Half a square torn from the back of an old wall calendar, ragged edges held flat under a wood-handled flathead screwdriver. The blue ballpoint presses deep enough to leave ridges on the reverse:",
          },
          {
            voice: "寂静",
            text: "\"You might have a use for this. Thank you.\"",
          },
          {
            voice: "躯体",
            text: "The wooden handle is worn smooth to a sheen, reassuringly solid in your grip, the steel blade nicked along its edge from years of prying tins and screws. The hands that lowered the basket past the partition have kept this tool a long time.",
          },
        ],
        day2_morning: [
          {
            voice: "记忆",
            text: "Half a sheet torn from an old wall calendar, one corner fluttering in the morning breeze under the weight of the wooden-handled screwdriver. The blue ballpoint trembles slightly, every stroke set down with care:",
          },
          {
            voice: "寂静",
            text: "\"You might have a use for this. Thank you.\"",
          },
          {
            voice: "躯体",
            text: "You slip the screwdriver into your coat pocket; the worn lacquered wood holds a quiet warmth against your palm. Beyond the partition all is still—perhaps the old man is packed and already heading toward the stairs.",
          },
        ],
      },
    },

    // ==================== Entryway ====================

    entry_intercom: {
      title: "Dead Video Intercom",
      variants: {
        power_off: [
          {
            voice: "寂静",
            text: "The wide-angle terminal flush in the entryway wall is pitch-black. Normally it woke with a soft glow two steps before you reached it, screening maintenance, couriers, and wrong doors; now the dark lens shrinks your forehead into a dim blur.",
          },
          {
            voice: "习惯",
            text: "Your index finger drifts almost by reflex toward the lower-right spot where \"Voice Unlock\" used to sit. Your fingertip meets cold glass and leaves only a faint print.",
          },
          {
            voice: "记忆",
            text: "Three years on this floor, and until last night your entire impression of the old man next door was a sleeve of gray cotton flashing past this screen. You never had to open the door—one tap on Mute kept the whole hallway out.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Gray daylight leaking around the doorframe skims the plastic faceplate, catching dust inside the speaker grille. No chime, no visitor pop-up.",
          },
          {
            voice: "躯体",
            text: "You rest your knuckles against the cold steel door for a moment. Beyond its heavy core, faint muffled footsteps tap down concrete stairs in the shaft—floor by floor, heading down.",
          },
        ],
      },
    },

    entry_cabinet: {
      title: "Smart Parcel Shoebox",
      variants: {
        power_off: [
          {
            voice: "躯体",
            text: "The upper parcel locker's magnetic latch has bitten shut for good. You hook your fingers into the recessed grip and yank twice—the sheet metal gives a dull thud that stings your fingertips without yielding a hair.",
          },
          {
            voice: "习惯",
            text: "The keypad is dead black. Locked inside is the last drone drop before the blackout: two boxes of instant coffee and a pack of wipes. Ten centimeters behind a steel plate, and completely out of reach.",
          },
          {
            voice: "寂静",
            text: "A faint scent of dry cardboard slips through the seam. You let go and watch the white crease pressed into your fingertips slowly fade.",
          },
        ],
        day2_morning: [
          {
            voice: "躯体",
            text: "Thankfully the lower shoe compartment still uses an old-fashioned magnetic wood door. One easy pull reveals your dusty canvas walking shoes sitting side by side on the shelf.",
          },
          {
            voice: "记忆",
            text: "You kneel to loosen and relace the stiffened strings. Wedged in the tread is a tiny flake of dried mud from some forgotten rainy crossing.",
          },
          {
            voice: "躯体",
            text: "Your heels slide snug against the canvas collars. Standing back up with solid soles on the tile, you feel steadier at once.",
          },
        ],
      },
    },

    entry_notice: {
      title: "\"24H Smart Butler\" Plaque",
      variants: {
        power_off: [
          {
            voice: "习惯",
            text: "Brushed gold lettering set in a walnut frame: \"CloudNest Full-Service Residences · Seamless Access · 24H Cloud Security & Supply Never Offline.\" In the lower left sits a QR code that no longer leads anywhere.",
          },
          {
            voice: "寂静",
            text: "The front door's emergency mechanical keyhole hides beneath a rubber cap, tucked out of sight below this plaque. Four days without power, yet the gilded promise on the wall still gleams spotless.",
          },
          {
            voice: "记忆",
            text: "On lease-signing day the agent tapped this plaque and laughed—said you could throw your keychain away once you moved in. You took the advice and buried the brass spare in an old envelope at the bottom of a junk box.",
          },
        ],
        day2_morning: [
          {
            voice: "寂静",
            text: "Slanting morning light washes the brushed words \"Seamless Access\" pale white. Below it, the deadbolt has been turned back, showing a bright lip of solid brass.",
          },
          {
            voice: "习惯",
            text: "You close your fist around the key again. The metal teeth dig into your palm—a small nuisance, sure, though at least it won't go offline in the middle of the night.",
          },
        ],
      },
    },

    // ==================== Stairwell ====================

    stair_robot: {
      title: "Stranded Delivery Bot (8F)",
      variants: {
        day2_morning: [
          {
            voice: "寂静",
            text: "A CloudNest hall courier bot sits wedged crookedly on the edge of the eighth-floor concrete landing. Its front caster hangs in empty air, the top hatch half-propped over a cold sealed meal tray clouded with condensation inside its lid.",
          },
          {
            voice: "习惯",
            text: "On polished corridor tile it used to glide past at speed—calling its own elevator, steering around ankles, chiming \"Your ration has arrived\" at the door. Without the lift, the very first ten-centimeter concrete step stopped it cold.",
          },
          {
            voice: "躯体",
            text: "You turn sideways to squeeze between its dead plastic shell and the handrail, your coat hem brushing cold casing. Your flashlight sweeps down the flight; worn concrete grits underfoot, every step ringing clean and loud.",
          },
        ],
        power_off: [
          {
            voice: "寂静",
            text: "A building delivery bot rests jammed against the eighth-floor concrete step, front wheel dangling in air, its half-open thermal bay holding an undelivered meal long gone cold.",
          },
          {
            voice: "躯体",
            text: "Without elevators and smooth hallway tiles, a ten-centimeter concrete drop defeats it completely. You slip past the shell and keep following the railing down.",
          },
        ],
      },
    },

    stair_note: {
      title: "Handwritten Note (4F Door)",
      variants: {
        day2_morning: [
          {
            voice: "记忆",
            text: "Half a ruled sheet torn from an old notebook, taped neatly at all four corners to the shut fourth-floor security door. Dust from the door paint clings under the clear tape; thick black gel ink reads:",
          },
          {
            voice: "寂静",
            text: "\"Fourth day with no power or water in the building. We headed out to the South Gate Lawn—see you outside.\"",
          },
          {
            voice: "躯体",
            text: "A draft from the stairwell lifts the lower-right corner; you press the tape back down with your thumb. From here you can already catch faint voices drifting up from below, and the bright clink of a metal kettle on stone steps.",
          },
          {
            voice: "记忆",
            text: "No broadcast push, no red unread badge—just people who left a line for whoever was still behind them. You tighten your grip on the flashlight and quicken your stride by half a beat.",
          },
        ],
        power_off: [
          {
            voice: "记忆",
            text: "Half a sheet of ruled paper taped cleanly to the shut fourth-floor door, written in firm black gel ink:",
          },
          {
            voice: "寂静",
            text: "\"Fourth day with no power or water in the building. We headed out to the South Gate Lawn—see you outside.\"",
          },
        ],
      },
    },

    // ==================== Bonus · Dev Studio Technical Exhibits ====================

    devlab_render: {
      title: "6-Pass Render & Lighting",
      variants: {
        default: [
          {
            voice: "渲染",
            text: "Each frame runs 6 layered passes on a 480x270 offscreen canvas: baked backdrop -> Y-Sort -> particles -> cutout light mask -> 3x scale & half-res Bloom -> 1440x810 crisp UI.",
          },
          {
            voice: "渲染",
            text: "Darkness is punched open on a separate light canvas via reverse compositing:\nctx.globalCompositeOperation\n  = 'destination-out';\nctx.drawImage(stamp, x, y);",
          },
          {
            voice: "渲染",
            text: "The blackout glitch calls getImageData / putImageData only during active fault bursts to shear scanlines and split RGB channels—zero per-frame readback in normal play, holding a steady 60 FPS.",
          },
        ],
      },
    },

    devlab_sprites: {
      title: "Flyweight Cache & Slicing",
      variants: {
        default: [
          {
            voice: "精灵",
            text: "SpriteCache follows the Flyweight pattern, baking the 38-color assets and 80x128 character sheet once at boot. At runtime every sprite is a cheap integer-snapped drawImage call—no per-pixel redraws.",
          },
          {
            voice: "精灵",
            text: "The 4x4 player sheet slices frames by facing direction and walk cycle:\nctx.drawImage(sheet,\n  frame*20, dir*32, 20, 32,\n  dx, dy, 20, 32);",
          },
          {
            voice: "精灵",
            text: "Final upscale locks to exact 3x nearest-neighbor with smoothing disabled:\nsctx.imageSmoothingEnabled=false\nsctx.drawImage(w,0,0,1440,810);",
          },
        ],
      },
    },

    devlab_follow: {
      title: "Breadcrumb AI & Bubbles",
      variants: {
        default: [
          {
            voice: "算法",
            text: "The follower logs the player's footsteps in a breadcrumb queue and trails 9 steps behind:\nif (dist > 3) trail.push({x,y});\ntarget = trail[len - 9];",
          },
          {
            voice: "算法",
            text: "Collision resolves X and Y axes independently: probe X first, then Y. Brushing against furniture slides smoothly along the wall edge and eliminates corner-snagging.",
          },
          {
            voice: "算法",
            text: "ThoughtSystem binds each floating bubble to a live worldPos reference, projecting via worldToScreen every frame with viewport clamping so captions stay anchored overhead while walking.",
          },
        ],
      },
    },

    devlab_audio: {
      title: "Zero-Asset WebAudio Synth",
      variants: {
        default: [
          {
            voice: "音频",
            text: "Zero external audio files across the entire game—every sound is built live on a WebAudio graph:\nNoise/Osc -> BiquadFilter\n  -> Gain -> DynamicsCompressorNode",
          },
          {
            voice: "音频",
            text: "The stairwell routes through a 0.16s DelayNode feedback loop for concrete echo, while radio tuning mixes bandpass-filtered white noise against a carrier sine wave.",
          },
          {
            voice: "音频",
            text: "Dawn birdsong is synthesized via scheduled pitch-sweep oscillators:\nosc.frequency\n  .exponentialRampToValueAtTime(\n    f2, t + 0.12);",
          },
        ],
      },
    },
  };
})(window.G = window.G || {});
