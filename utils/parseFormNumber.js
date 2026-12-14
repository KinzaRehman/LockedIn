module.exports = function parseFormNumber(text) {
  const decimalNumber = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  if (!decimalNumber.test(text)) return NaN;
  return Number(text);
};
