// origin: siso build. Words of the board and the list you can put in order, Vietnamese and English.
export const movesVi = {
  'stage.label': 'bảng việc', 'stage.none': 'Trống', 'stage.move': 'Chuyển {name}', 'stage.to': 'Chuyển sang', 'stage.here': 'Đang ở đây', 'stage.add': 'Thêm vào {stage}', 'stage.unfold': 'Mở cột {stage}', 'stage.fold': 'Thu cột {stage}', 'stage.over': 'Quá {count}', 'stage.of': '{count} trên {limit}', 'stage.failed': 'Chưa chuyển được {name}. Thẻ đã về chỗ cũ.', 'stage.more': 'Còn {count} nữa',
  'stage.how': 'Nhấn phím cách để nhấc thẻ, dùng mũi tên để dời, phím cách để đặt xuống, Esc để trả về.',
  'say.lift': 'Đã nhấc {name}.', 'say.over': '{name}: cột {stage}, vị trí {place}.', 'say.drop': 'Đã đặt {name} vào {stage}.', 'say.back': '{name} về chỗ cũ.', 'say.refused': '{name} không vào được {stage}. {why}',
  'sort.label': 'danh sách', 'sort.grip': 'Dời {name}', 'sort.top': 'Đưa lên đầu', 'sort.place': '{name}, vị trí {place} trên {count}.',
}
export const movesEn: Record<keyof typeof movesVi, string> = {
  'stage.label': 'board', 'stage.none': 'Nothing here', 'stage.move': 'Move {name}', 'stage.to': 'Move to', 'stage.here': 'It is here', 'stage.add': 'Add to {stage}', 'stage.unfold': 'Open {stage}', 'stage.fold': 'Fold {stage}', 'stage.over': '{count} over', 'stage.of': '{count} of {limit}', 'stage.failed': '{name} could not be moved. It is back where it was.', 'stage.more': '{count} more',
  'stage.how': 'Press Space to lift a card, arrows to carry it, Space to put it down, Escape to put it back.',
  'say.lift': '{name} lifted.', 'say.over': '{name}: {stage}, place {place}.', 'say.drop': '{name} is now in {stage}.', 'say.back': '{name} is back where it was.', 'say.refused': '{name} cannot go to {stage}. {why}',
  'sort.label': 'list', 'sort.grip': 'Move {name}', 'sort.top': 'Move to the top', 'sort.place': '{name}, place {place} of {count}.',
}
