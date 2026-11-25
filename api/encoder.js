// encodeAttributeJSON may be used to sanitize the stringified
// JSON of obj.
// Use this to prevent <script> breakouts and end-of-input issues.
function encodeAttributeJSON(obj) {
  return JSON.stringify(obj)
    .replaceAll('&', '\\u0026')
    .replaceAll("'", '\\u0027')
    .replaceAll('<', '\\u003c')   // prevents "</script>" breakout
    .replaceAll('>', '\\u003e');
}

module.exports = {
  encodeAttributeJSON
};