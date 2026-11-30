module.exports = function parseFormNumber(text) {
  // check the text first so an empty field does not turn into zero
  const decimalNumber = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  if (!decimalNumber.test(text)) return NaN;
  return Number(text);
};
