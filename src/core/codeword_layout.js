/**
 * ECC200 "Utah" module placement (ISO/IEC 16022 Annex F) for the mapping
 * matrix, i.e. the data regions with their finder and timing borders removed.
 * Returns one entry per codeword: eight { row, column } positions, MSB first.
 */
export function build_codeword_layout(row_count, column_count) {
  const claimed = new Uint8Array(row_count * column_count);
  const layout = [];

  function claim(row, column) {
    let resolved_row = row;
    let resolved_column = column;
    if (resolved_row < 0) {
      resolved_row += row_count;
      resolved_column += 4 - ((row_count + 4) & 7);
    }
    if (resolved_column < 0) {
      resolved_column += column_count;
      resolved_row += 4 - ((column_count + 4) & 7);
    }
    claimed[resolved_row * column_count + resolved_column] = 1;
    return { row: resolved_row, column: resolved_column };
  }

  const utah_shape = (row, column) => [
    claim(row - 2, column - 2), claim(row - 2, column - 1),
    claim(row - 1, column - 2), claim(row - 1, column - 1), claim(row - 1, column),
    claim(row, column - 2), claim(row, column - 1), claim(row, column),
  ];
  const last_row = row_count - 1;
  const last_column = column_count - 1;
  const corner_one = () => [
    claim(last_row, 0), claim(last_row, 1), claim(last_row, 2), claim(0, column_count - 2),
    claim(0, last_column), claim(1, last_column), claim(2, last_column), claim(3, last_column),
  ];
  const corner_two = () => [
    claim(row_count - 3, 0), claim(row_count - 2, 0), claim(last_row, 0), claim(0, column_count - 4),
    claim(0, column_count - 3), claim(0, column_count - 2), claim(0, last_column), claim(1, last_column),
  ];
  const corner_three = () => [
    claim(last_row, 0), claim(last_row, last_column), claim(0, column_count - 3), claim(0, column_count - 2),
    claim(0, last_column), claim(1, column_count - 3), claim(1, column_count - 2), claim(1, last_column),
  ];
  const corner_four = () => [
    claim(row_count - 3, 0), claim(row_count - 2, 0), claim(last_row, 0), claim(0, column_count - 2),
    claim(0, last_column), claim(1, last_column), claim(2, last_column), claim(3, last_column),
  ];

  const is_unclaimed = (row, column) => claimed[row * column_count + column] === 0;
  let row = 4;
  let column = 0;
  let used_corner_one = false;
  let used_corner_two = false;
  let used_corner_three = false;
  let used_corner_four = false;

  do {
    if (row === row_count && column === 0 && used_corner_one === false) {
      layout.push(corner_one());
      row -= 2; column += 2; used_corner_one = true;
    } else if (row === row_count - 2 && column === 0 && (column_count & 3) > 0 && used_corner_two === false) {
      layout.push(corner_two());
      row -= 2; column += 2; used_corner_two = true;
    } else if (row === row_count + 4 && column === 2 && (column_count & 7) === 0 && used_corner_three === false) {
      layout.push(corner_three());
      row -= 2; column += 2; used_corner_three = true;
    } else if (row === row_count - 2 && column === 0 && (column_count & 7) === 4 && used_corner_four === false) {
      layout.push(corner_four());
      row -= 2; column += 2; used_corner_four = true;
    } else {
      do {
        if (row < row_count && column >= 0 && is_unclaimed(row, column)) {
          layout.push(utah_shape(row, column));
        }
        row -= 2; column += 2;
      } while (row >= 0 && column < column_count);
      row += 1; column += 3;
      do {
        if (row >= 0 && column < column_count && is_unclaimed(row, column)) {
          layout.push(utah_shape(row, column));
        }
        row += 2; column -= 2;
      } while (row < row_count && column >= 0);
      row += 3; column += 1;
    }
  } while (row < row_count || column < column_count);

  return layout;
}
