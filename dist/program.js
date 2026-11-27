export function makeProgram(exhibits, order, lastPlayed, random = Math.random) {
  const program = [...exhibits];
  if (order === 'sequential') return program;

  for (let index = program.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [program[index], program[other]] = [program[other], program[index]];
  }
  if (program.length > 1 && program[0] === lastPlayed) {
    program.push(program.shift());
  }
  return program;
}
