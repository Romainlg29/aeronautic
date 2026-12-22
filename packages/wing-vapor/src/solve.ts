/** Bring the row with the largest entry of a column up to its diagonal */
const pivotRows = (
  matrix: Float64Array[],
  right: Float64Array,
  column: number,
) => {
  let pivot = column;

  for (let row = column + 1; row < right.length; row++) {
    if (Math.abs(matrix[row][column]) > Math.abs(matrix[pivot][column])) {
      pivot = row;
    }
  }

  [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];
  [right[column], right[pivot]] = [right[pivot], right[column]];
};

/** Take a column out of every row under its diagonal */
const eliminate = (
  matrix: Float64Array[],
  right: Float64Array,
  column: number,
) => {
  const lead = matrix[column][column] || 1e-12;

  for (let row = column + 1; row < right.length; row++) {
    const factor = matrix[row][column] / lead;

    if (factor === 0) continue;

    for (let entry = column; entry < right.length; entry++) {
      matrix[row][entry] -= factor * matrix[column][entry];
    }

    right[row] -= factor * right[column];
  }
};

/**
 * Solve a small dense linear system, by Gaussian elimination with partial
 * pivoting.
 * @param matrix The rows, overwritten
 * @param right The right-hand side, overwritten
 * @returns The solution
 * @internal
 */
export const solve = (
  matrix: Float64Array[],
  right: Float64Array,
): Float64Array => {
  const solution = new Float64Array(right.length);

  for (let column = 0; column < right.length; column++) {
    pivotRows(matrix, right, column);
    eliminate(matrix, right, column);
  }

  for (let row = right.length - 1; row >= 0; row--) {
    let sum = right[row];

    for (let entry = row + 1; entry < right.length; entry++) {
      sum -= matrix[row][entry] * solution[entry];
    }

    solution[row] = sum / (matrix[row][row] || 1e-12);
  }

  return solution;
};
