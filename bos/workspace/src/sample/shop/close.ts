// origin: siso build. The made-up home shop's things seen close: where on the photo each part is, what to say of it, and a real photo of it. The photos
// are further views of the same pieces out of the collection all its pictures come from (`photos.json`).
import type { Close } from '../../shop/settings.ts'

/** Where on the photo, in hundredths from the left and the top, and how many times nearer; `0` is the whole thing, as it stands at home. */
type Part = [at: [number, number, number] | 0, en: [string, string], vi: [string, string]]
const PARTS: Record<string, Part[]> = {
  'low-sofa-cream': [
    [[88, 44, 3.4], ['Square arms', 'A seam along every edge keeps the line straight.'], ['Tay ghế vuông', 'Đường may chạy dọc từng cạnh, giữ dáng thẳng.']],
    [[17, 66, 5], ['Thin metal legs', 'Black and square, and high enough to sweep under.'], ['Chân kim loại mảnh', 'Đen, vuông, đủ cao để quét nhà bên dưới.']],
    [[45, 53, 4.5], ['Cream is never one colour', 'Light and sandy threads, woven together.'], ['Màu kem không chỉ một màu', 'Sợi sáng và sợi màu cát dệt vào nhau.']],
    [0, ['Against a dark wall', 'It needs nothing else but a cushion.'], ['Trước bức tường tối', 'Chỉ cần thêm một chiếc gối.']],
  ],
  'tufted-sofa-emerald': [
    [[50, 50, 4.5], ['Green with depth', 'Dark and light threads make the colour move with the light.'], ['Màu xanh có chiều sâu', 'Sợi đậm sợi nhạt, màu đổi theo ánh sáng.']],
    [[90, 50, 3], ['Slim from the side', 'The arm runs down to the leg in one line.'], ['Gọn khi nhìn ngang', 'Tay ghế chạy xuống chân thành một đường.']],
    [0, ['By a big window', 'Three sit here and watch the street.'], ['Bên cửa sổ lớn', 'Ba người ngồi ngắm phố.']],
  ],
  'chesterfield-sofa-warm-grey': [
    [[45, 41, 4.5], ['Deep buttons', 'Each one is pulled in, and the folds run from one to the next.'], ['Nút rút sâu', 'Từng nút kéo chặt, nếp gấp nối từ nút này sang nút kia.']],
    [[11, 43, 5], ['The rolled arm', 'The cloth is laid in pleats around it, like a shell.'], ['Tay ghế cuộn', 'Vải xếp ly quanh tay ghế như vỏ ốc.']],
    [[23, 65, 6], ['Turned feet', 'Solid wood, in rings.'], ['Chân tiện', 'Gỗ đặc, tiện thành từng vòng.']],
    [0, ['In a light room', 'Old shape, white walls. They like each other.'], ['Trong căn phòng sáng', 'Dáng xưa, tường trắng. Rất hợp nhau.']],
  ],
  'leather-corner-sofa-black': [
    [[21, 43, 4.5], ['A round cushion for your arm', 'One at each end. It moves where you need it.'], ['Gối tròn kê tay', 'Mỗi đầu một chiếc, đặt đâu cũng được.']],
    [[50, 50, 4.5], ['Stitched seats', 'Real leather, sewn in squares.'], ['Mặt ngồi may ô', 'Da thật, may thành từng ô vuông.']],
    [[20, 65, 6], ['Warm wooden legs', 'The only brown on it.'], ['Chân gỗ ấm', 'Chút nâu duy nhất trên ghế.']],
    [0, ['High above the town', 'The long side goes by the window.'], ['Trên tầng cao', 'Phía dài đặt bên cửa sổ.']],
  ],
  'leather-club-chair-cognac': [
    [[65, 54, 4], ['Leather with a grain', 'No two hides look the same.'], ['Da có vân', 'Không tấm da nào giống tấm nào.']],
    [[25, 52, 2.6], ['Square from every side', 'Straight arms, straight back, short legs.'], ['Vuông từ mọi phía', 'Tay thẳng, lưng thẳng, chân ngắn.']],
    [0, ['In the reading corner', 'With a lamp, and something to put your cup on.'], ['Trong góc đọc sách', 'Thêm một ngọn đèn và chỗ đặt tách trà.']],
  ],
  'round-armchair-dark-brown': [
    [[86, 45, 3], ['It holds you', 'Back and arms are one round shell.'], ['Ôm lấy bạn', 'Lưng và tay là một vòng cong liền.']],
    [[31, 87, 4.5], ['Feet of dark wood', 'Wide at the top, narrow on the floor.'], ['Chân gỗ sẫm', 'Trên rộng, dưới thon.']],
    [0, ['Under the stairs', 'It fits where a sofa would not.'], ['Dưới cầu thang', 'Vừa chỗ mà sofa không vừa.']],
  ],
  'tub-armchair-marine': [
    [[48, 22, 3.4], ['Small buttons inside', 'They sit in diamonds, all the way round.'], ['Nút nhỏ bên trong', 'Xếp hình thoi chạy vòng quanh lưng.']],
    [[28, 85, 4.5], ['Dark legs', 'Straight in front, bent at the back.'], ['Chân sẫm màu', 'Trước thẳng, sau hơi cong.']],
    [[88, 45, 1.8], ['Good from behind, too', 'Put it in the middle of the room.'], ['Phía sau cũng đẹp', 'Cứ đặt giữa phòng.']],
  ],
  'frame-armchair-white': [
    [[80, 46, 3.4], ['An open frame', 'The arm is a flat bar, the colour of brass.'], ['Khung hở', 'Tay ghế là thanh dẹt màu đồng.']],
    [[36, 84, 3.2], ['It seems to float', 'The seat hangs between two frames.'], ['Như đang lơ lửng', 'Mặt ngồi nằm giữa hai khung.']],
    [0, ['In the evening', 'White and brass, and a dark wall behind.'], ['Buổi tối', 'Trắng và đồng trước bức tường sẫm.']],
  ],
  'leather-side-chair-grey': [
    [[62, 58, 3.4], ['A seat with a border', 'A fine seam goes round the cushion.'], ['Mặt ngồi có viền', 'Đường chỉ mảnh chạy quanh đệm.']],
    [[30, 20, 3], ['High at the back', 'The leather gets lighter where it is pulled.'], ['Lưng cao', 'Da sáng hơn ở chỗ căng.']],
    [[38, 84, 4], ['Thin legs', 'You carry it to the window with one hand.'], ['Chân mảnh', 'Một tay cũng bê được ra cửa sổ.']],
    [0, ['In the morning', 'A picture, a lamp, and you.'], ['Buổi sáng', 'Một bức tranh, một ngọn đèn, và bạn.']],
  ],
  'swivel-armchair-beige': [
    [[72, 38, 3], ['Arms that open', 'Low in front and high where your head goes.'], ['Tay ghế mở', 'Thấp phía trước, cao phía đầu.']],
    [[50, 75, 4.5], ['Sand and straw', 'A strong weave in two light colours.'], ['Màu cát và rơm', 'Vải dệt chắc từ hai màu sáng.']],
    [0, ['Turn to the window, turn back', 'It goes all the way round.'], ['Xoay ra cửa sổ, xoay lại', 'Ghế quay trọn một vòng.']],
  ],
  'leather-recliner-saddle': [
    [[36, 48, 4], ['Studs along the arm', 'Small metal heads, set one by one.'], ['Đinh tán dọc tay ghế', 'Từng đầu đinh nhỏ xếp đều nhau.']],
    [[58, 72, 2.2], ['Lean back', 'The footrest comes up by itself. No handle, no motor.'], ['Ngả lưng', 'Gác chân tự nâng lên. Không cần gạt, không mô-tơ.']],
    [0, ['Sunday afternoon', 'You will not hear the phone.'], ['Chiều Chủ nhật', 'Điện thoại reo cũng không nghe.']],
  ],
  'storage-ottoman-green': [
    [[88, 35, 3.8], ['A piped edge', 'A round seam goes all along the lid.'], ['Viền nổi', 'Đường viền tròn chạy quanh nắp.']],
    [[50, 38, 2.4], ['Lift the lid', 'Blankets, toys, whatever has no place.'], ['Nhấc nắp lên', 'Chăn, đồ chơi, hay thứ gì chưa có chỗ.']],
    [0, ['In the hall', 'Sit down for your shoes, and hide the scarf.'], ['Ở lối vào', 'Ngồi mang giày, cất luôn khăn quàng.']],
  ],
  'square-ottoman-sage': [
    [[62, 52, 4.5], ['Small steps of green', 'Sage and cream threads, in a fine zigzag.'], ['Những nấc xanh nhỏ', 'Sợi xanh xám và kem đan chữ chi thật mịn.']],
    [[38, 48, 3.2], ['A seam along the edge', 'Soft where your knees go past.'], ['Đường viền quanh mép', 'Êm khi đầu gối lướt qua.']],
    [[38, 66, 5], ['Wooden feet', 'Dark brown, and wide at the top.'], ['Chân gỗ', 'Nâu sẫm, rộng ở phần trên.']],
  ],
  'cube-pouf-sage': [
    [[80, 30, 3.6], ['Like a knitted jumper', 'Sage and cream threads, in a zigzag.'], ['Như áo len', 'Sợi xanh xám và kem đan hình chữ chi.']],
    [[37, 84, 4.5], ['Round feet', 'They keep the cloth off the floor.'], ['Chân tròn', 'Giữ vải không chạm sàn.']],
    [0, ['Anywhere', 'A seat today, a footstool tomorrow.'], ['Đặt đâu cũng được', 'Nay là ghế, mai là chỗ gác chân.']],
  ],
  'bed-bench-beige': [
    [[35, 30, 3.8], ['Buttoned by the row', 'Soft squares, drawn in deep.'], ['Nút rút từng hàng', 'Ô mềm, rút sâu.']],
    [[55, 40, 2], ['Room inside', 'The lid stays up while you look.'], ['Bên trong rộng', 'Nắp giữ nguyên khi bạn tìm đồ.']],
    [0, ['At the foot of the bed', 'For the bedspread at night.'], ['Cuối giường', 'Chỗ để khăn phủ giường ban đêm.']],
  ],
  'daybed-cream': [
    [[18, 40, 4], ['A bolster at each end', 'Under your neck, or behind your back.'], ['Mỗi đầu một gối ôm', 'Kê cổ hay tựa lưng đều được.']],
    [[55, 47, 4.5], ['Small flat buttons', 'They keep the cushion where it is.'], ['Nút nhỏ dẹt', 'Giữ đệm nằm yên một chỗ.']],
    [0, ['By day a seat', 'By night a bed for a friend.'], ['Ban ngày là ghế', 'Ban đêm là giường cho bạn.']],
  ],
  'family-corner-sofa-charcoal': [
    [[88, 48, 4.5], ['Two greys', 'Light and dark threads. Small marks hide well.'], ['Hai sắc xám', 'Sợi sáng sợi tối, vết nhỏ khó thấy.']],
    [[25, 66, 6], ['Strong wooden feet', 'One under every corner.'], ['Chân gỗ chắc', 'Mỗi góc một chân.']],
    [0, ['Everybody fits', 'Six people, and one of them lies down.'], ['Đủ chỗ cho cả nhà', 'Sáu người, một người còn được nằm.']],
  ],
  'tufted-dining-chair-charcoal': [
    [[18, 32, 4.5], ['Buttons from side to side', 'The same on both chairs.'], ['Nút rút khắp lưng', 'Hai ghế như nhau.']],
    [[64, 24, 3], ['A rolled top', 'Something to hold when you pull it out.'], ['Đỉnh lưng cuộn', 'Dễ nắm khi kéo ghế.']],
    [0, ['At a round table', 'Dinner takes longer here.'], ['Bên bàn tròn', 'Bữa tối ở đây lâu hơn.']],
  ],
  'sled-chair-oat': [
    [[25, 52, 4], ['A firm seat', 'With a thin black frame right under it.'], ['Mặt ngồi chắc', 'Khung đen mảnh nằm ngay bên dưới.']],
    [[82, 52, 5], ['Woven thick', 'Oat and white, like rough linen.'], ['Dệt dày', 'Màu yến mạch và trắng, như vải lanh thô.']],
    [0, ['They slide easily', 'No legs to catch on the rug.'], ['Dễ trượt', 'Không có chân vướng vào thảm.']],
  ],
  'shell-chair-white': [
    [[24, 62, 5], ['Crossed wires', 'They hold the legs, and nearly vanish.'], ['Dây thép bắt chéo', 'Giữ chân ghế mà gần như không thấy.']],
    [[72, 64, 3.4], ['Four legs of dark wood', 'Each in a metal shoe.'], ['Bốn chân gỗ sẫm', 'Mỗi chân có cổ kim loại.']],
    [[30, 50, 2], ['One shell', 'Seat and back in a single piece.'], ['Một vỏ liền', 'Mặt ngồi và lưng là một.']],
  ],
  'leather-counter-stool-black': [
    [[62, 40, 4], ['A thick seat', 'Ribbed, and rounded at the front.'], ['Mặt ngồi dày', 'Có gân, bo tròn phía trước.']],
    [[45, 50, 1.3], ['Thin from the side', 'The back leans with you, just a little.'], ['Mảnh khi nhìn ngang', 'Lưng hơi ngả theo người ngồi.']],
    [0, ['At the counter', 'Breakfast for two, with a view of the cook.'], ['Bên quầy bếp', 'Bữa sáng cho hai người, ngắm người nấu.']],
  ],
  'round-bar-stool-hemp': [
    [[50, 20, 3.6], ['It turns', 'A thick round cushion on a ring of wood.'], ['Xoay được', 'Đệm tròn dày trên vòng gỗ.']],
    [[50, 58, 3], ['A ring for your feet', 'On every side, so you never look for it.'], ['Vòng gác chân', 'Phía nào cũng có, khỏi phải tìm.']],
    [0, ['In a green kitchen', 'Two of them, and the kitchen has a bar.'], ['Trong căn bếp xanh', 'Hai chiếc là bếp thành quầy.']],
  ],
  'basket-side-table-grey': [
    [[70, 10, 4], ['A top with a rim', 'The cup stays where it is.'], ['Mặt bàn có gờ', 'Tách trà không trượt đi.']],
    [[50, 52, 2.4], ['A soft basket', 'Deep enough for yarn, a book and the remote.'], ['Giỏ mềm', 'Đủ sâu cho cuộn len, cuốn sách và cái điều khiển.']],
    [0, ['Beside the armchair', 'Everything within reach.'], ['Cạnh ghế bành', 'Cái gì cũng trong tầm tay.']],
  ],
  'drawer-side-table-black': [
    [[62, 26, 3.6], ['A deep drawer', 'With one round silver knob.'], ['Ngăn kéo sâu', 'Một núm tròn màu bạc.']],
    [[35, 80, 3.6], ['Curved legs', 'They go in, then out again at the foot.'], ['Chân cong', 'Thu vào rồi loe ra ở chân.']],
    [0, ['Next to a light chair', 'Black looks best beside something pale.'], ['Cạnh ghế màu sáng', 'Màu đen đẹp nhất khi đứng cạnh màu nhạt.']],
  ],
  'desk-one-drawer-walnut': [
    [[15, 20, 4], ['The drawer runs on rails', 'It goes all the way out, and quietly.'], ['Ngăn kéo có ray', 'Kéo ra hết cỡ, rất êm.']],
    [[65, 16, 5], ['A warm grain', 'Stained in walnut brown.'], ['Vân gỗ ấm', 'Nhuộm màu óc chó.']],
    [0, ['One window, one lamp', 'And a door you can close.'], ['Một cửa sổ, một ngọn đèn', 'Và cánh cửa khép lại được.']],
  ],
  'kitchen-table-black': [
    [[62, 32, 4], ['The drawer under the top', 'For the forks, or for the matches.'], ['Ngăn kéo dưới mặt bàn', 'Để nĩa, hoặc để diêm.']],
    [0, ['In a small kitchen', 'A bowl of fruit, and two chairs.'], ['Trong căn bếp nhỏ', 'Một bát trái cây và hai chiếc ghế.']],
  ],
  'shelf-desk-white': [
    [[10, 16, 4], ['A white top, a black frame', 'Two thin rods in a cross keep it steady.'], ['Mặt trắng, khung đen', 'Hai thanh mảnh bắt chéo giữ bàn vững.']],
    [[78, 52, 2.4], ['Two shelves at the side', 'Paper above, the printer below.'], ['Hai kệ bên hông', 'Giấy ở trên, máy in ở dưới.']],
    [0, ['In a white room', 'Light enough to move on a whim.'], ['Trong căn phòng trắng', 'Nhẹ, thích thì dời chỗ.']],
  ],
  'pine-coffee-table-mahogany': [
    [[86, 46, 4.5], ['Turned like beads', 'Each leg is a row of round rings.'], ['Tiện như chuỗi hạt', 'Mỗi chân là một chuỗi vòng tròn.']],
    [0, ['In front of the sofa', 'Magazines below, tea on top.'], ['Trước sofa', 'Báo ở dưới, trà ở trên.']],
  ],
  'lift-coffee-table-oak': [
    [[45, 32, 2.6], ['The top comes up to you', 'On two steel arms. Below it is room for everything.'], ['Mặt bàn nâng lên', 'Trên hai tay thép. Bên dưới để được mọi thứ.']],
    [[58, 28, 5], ['Pale oak', 'A fine grain with a few knots.'], ['Sồi nhạt màu', 'Vân mịn, điểm vài mắt gỗ.']],
  ],
  'tufted-bed-charcoal': [
    [[20, 30, 3.8], ['A back to read against', 'Deep buttons on a thick, soft board.'], ['Đầu giường để tựa đọc sách', 'Nút rút sâu trên tấm đệm dày, êm.']],
    [[41, 78, 4.5], ['Cloth to the floor', 'And a wooden foot under each corner.'], ['Bọc vải xuống tận chân', 'Mỗi góc một chân gỗ.']],
    [[65, 70, 5], ['Charcoal, with a stripe', 'Brown and grey threads, side by side.'], ['Xám than có sọc', 'Sợi nâu và sợi xám nằm cạnh nhau.']],
  ],
  'stud-bed-beige': [
    [[9, 24, 4], ['Studs around the edge', 'They follow the cut of the corner.'], ['Đinh tán quanh viền', 'Chạy theo góc cắt của đầu giường.']],
    [[41, 78, 4.5], ['Short wooden feet', 'The frame seems to lie on the floor.'], ['Chân gỗ ngắn', 'Khung giường như nằm sát sàn.']],
  ],
  'velvet-quilt-plum': [
    [[35, 62, 3.4], ['Sewn in small waves', 'Row after row, all the way down.'], ['May thành gợn sóng nhỏ', 'Hết hàng này đến hàng khác.']],
    [[70, 32, 3.4], ['Two sides', 'Velvet on top, smooth cotton below.'], ['Hai mặt', 'Trên là nhung, dưới là vải trơn.']],
    [0, ['On a pale bed', 'One dark colour is enough.'], ['Trên chiếc giường sáng', 'Một màu đậm là đủ.']],
  ],
  'shaggy-rug-cream': [
    [[45, 50, 4], ['So deep your toes disappear', 'Long soft threads on a strong back.'], ['Dày đến lút ngón chân', 'Sợi dài mềm trên nền chắc.']],
    [0, ['In a bright room', 'It makes the echo go away.'], ['Trong căn phòng sáng', 'Tiếng vang cũng biến mất.']],
  ],
  'jute-rug-natural': [
    [[50, 50, 4.5], ['Straw, sand and earth', 'The colours are those of the plant.'], ['Màu rơm, cát và đất', 'Đúng màu của cây đay.']],
    [[84, 46, 3], ['Woven flat', 'A door opens over it, and a chair slides.'], ['Dệt phẳng', 'Cửa mở qua được, ghế kéo dễ dàng.']],
  ],
  'globe-table-lamp-white-marble': [
    [[50, 18, 1.6], ['Switch it on', 'The glass turns from grey to honey.'], ['Bật lên', 'Quả cầu từ xám chuyển sang màu mật.']],
    [[50, 80, 4.5], ['Real marble', 'Every foot has other veins.'], ['Đá cẩm thạch thật', 'Mỗi chân đèn một đường vân khác.']],
    [0, ['By your chair', 'Just enough to read by.'], ['Cạnh ghế ngồi', 'Vừa đủ sáng để đọc.']],
  ],
  'globe-floor-lamp-terrazzo': [
    [[50, 90, 6], ['A foot of small stones', 'Pink, with chips of grey and white.'], ['Chân đèn từ đá vụn', 'Nền hồng, lẫn mảnh xám và trắng.']],
    [[50, 12, 2], ['Warm light, high up', 'A round glass at the height of your eyes.'], ['Ánh sáng ấm trên cao', 'Quả cầu kính ngang tầm mắt.']],
    [0, ['Behind a green chair', 'It looks over your shoulder.'], ['Sau chiếc ghế xanh', 'Nghiêng qua vai bạn đọc cùng.']],
  ],
  'disc-lamp-black': [
    [[42, 9, 4], ['A disc as thin as a book', 'The light is hidden inside.'], ['Đĩa mỏng như cuốn sách', 'Đèn giấu ở bên trong.']],
    [[42, 20, 2.2], ['It shines straight down', 'On the page, and not in your eyes.'], ['Chiếu thẳng xuống', 'Lên trang sách, không chói mắt.']],
    [0, ['On a side table', 'It takes no more room than a cup.'], ['Trên bàn nhỏ', 'Không chiếm chỗ hơn một chiếc tách.']],
  ],
  'task-lamp-black': [
    [[60, 90, 4], ['A socket in the foot', 'Charge your phone while you read.'], ['Ổ sạc ở chân đèn', 'Sạc điện thoại trong lúc đọc.']],
    [[55, 10, 5], ['A cap of light wood', 'Take it there when you turn the head.'], ['Chóp gỗ sáng', 'Cầm vào đó khi xoay đèn.']],
    [0, ['Turned to the wall', 'Then it lights the whole corner.'], ['Quay vào tường', 'Cả góc phòng sáng lên.']],
  ],
  'lantern-sconce-bronze': [
    [[55, 27, 3], ['A strong arm', 'It holds the glass away from the wall.'], ['Tay đèn chắc', 'Giữ chụp kính cách tường.']],
    [0, ['Beside the bed', 'And the table stays free.'], ['Cạnh giường', 'Mặt bàn vẫn trống.']],
  ],
  'drum-chandelier-nickel': [
    [[50, 88, 4], ['Four arms in the middle', 'Brushed metal, with a small ball below.'], ['Bốn nhánh ở giữa', 'Kim loại mờ, dưới có quả cầu nhỏ.']],
    [0, ['Over the long table', 'Hang it low. People stay longer.'], ['Trên bàn ăn dài', 'Treo thấp một chút. Khách ngồi lâu hơn.']],
  ],
  'arch-mirror-whitewash': [
    [[30, 65, 4], ['White that has been around', 'The wood shows at the edges, on purpose.'], ['Màu trắng phong sương', 'Gỗ lộ ra ở mép, cố ý như vậy.']],
    [0, ['Over a table in the hall', 'One more window in the house.'], ['Trên bàn ở lối vào', 'Nhà có thêm một ô cửa sổ.']],
  ],
  'dot-clock-brass': [
    [[30, 30, 2.6], ['Four numbers, eight dots', 'And thin black hands.'], ['Bốn số, tám chấm', 'Cùng đôi kim đen mảnh.']],
    [0, ['Above the sideboard', 'You read it from across the room.'], ['Trên tủ thấp', 'Đứng cuối phòng vẫn xem được giờ.']],
  ],
  'planter-on-stand-red': [
    [[50, 38, 4], ['Half red, half sand', 'The glaze stops in one clean line.'], ['Nửa đỏ, nửa màu cát', 'Lớp men dừng ở một đường gọn gàng.']],
    [[78, 45, 3.4], ['It stands in a ring of steel', 'Take the pot out to water the plant.'], ['Đứng trong giá thép', 'Nhấc chậu ra khi tưới cây.']],
    [0, ['Three are a garden', 'Put the tallest at the back.'], ['Ba chậu là một khu vườn', 'Cao nhất đặt phía sau.']],
  ],
  'tassel-cushion-ivory': [
    [[75, 46, 3.6], ['A row of little tassels', 'Blue, sand and grey, side by side.'], ['Một hàng tua nhỏ', 'Xanh, cát và xám xen nhau.']],
    [0, ['On brown leather', 'Where it is seen best.'], ['Trên da nâu', 'Nổi bật nhất ở đó.']],
  ],
  'map-cushion-taupe': [
    [[84, 78, 3], ['Printed from a wooden block', 'So no two lines are quite the same.'], ['In từ khuôn gỗ', 'Không đường nào giống hệt đường nào.']],
    [[50, 50, 1.2], ['Plain at the back', 'Turn it round when the room is loud enough.'], ['Mặt sau trơn', 'Lật lại khi phòng đã đủ hoa văn.']],
  ],
  'copper-saucepan-copper': [
    [[60, 42, 3], ['A handle of steel', 'Long, and riveted to the pan.'], ['Tay cầm bằng thép', 'Dài, tán đinh vào thân nồi.']],
    [0, ['Pretty enough to leave out', 'It goes from the stove to the table.'], ['Đẹp đến mức không cần cất', 'Từ bếp ra thẳng bàn ăn.']],
  ],
  'cookware-set-black': [
    [[75, 52, 4], ['Handles you can hold', 'Soft to the touch, and set wide.'], ['Quai dễ cầm', 'Mềm tay và đủ rộng.']],
    [0, ['All of it at once', 'Soup, rice, and something in the pan.'], ['Dùng cùng lúc', 'Canh, cơm, và món xào.']],
  ],
  'grill-pan-black': [
    [[62, 47, 3.6], ['Three rivets', 'The handle will not turn in your hand.'], ['Ba đinh tán', 'Tay cầm không xoay trong tay.']],
    [0, ['For every evening', 'Light, quick, and easy to wash.'], ['Cho mỗi buổi tối', 'Nhẹ, nhanh, dễ rửa.']],
  ],
  'copper-jug-copper': [
    [[35, 50, 2.4], ['Marks of the hammer', 'They catch the light, each one a little differently.'], ['Dấu búa gõ', 'Bắt sáng, mỗi dấu một kiểu.']],
    [0, ['In the evening', 'Cold water, and a cup for each of you.'], ['Buổi tối', 'Nước mát, mỗi người một cốc.']],
  ],
  'garden-sofa-grey': [
    [[90, 36, 4], ['A bent arm', 'Smooth metal, warm in the sun.'], ['Tay ghế uốn cong', 'Kim loại nhẵn, ấm trong nắng.']],
    [[30, 32, 4], ['A zip in every cushion', 'The covers come off for the wash.'], ['Đệm nào cũng có khoá kéo', 'Tháo vỏ ra giặt.']],
    [[80, 60, 3.4], ['Tied to the frame', 'The wind does not get the cushions.'], ['Buộc vào khung', 'Gió không thổi bay đệm.']],
  ],
  'adirondack-chair-brown': [
    [[38, 35, 3.4], ['Boards like a fan', 'They open towards the top.'], ['Thanh gỗ xoè như quạt', 'Mở rộng dần lên trên.']],
    [[65, 50, 1.6], ['Low and leaning back', 'The arms are wide enough for a glass.'], ['Thấp và ngả ra sau', 'Tay ghế đủ rộng để đặt ly nước.']],
  ],
}
/** Every thing that has its parts shown close, by its own id. `at`: where the pictures lie. */
export const closeAt = (at: string): Record<string, Close[]> => Object.fromEntries(Object.entries(PARTS).map(([id, parts]) => [id, parts.map(([on, en, vi], n): Close => ({
  pic: `${at}/close/${id}-${n + 1}-1400.webp`, title: { en: en[0], vi: vi[0] }, line: { en: en[1], vi: vi[1] }, ...(on ? { at: on } : {}),
}))]))
