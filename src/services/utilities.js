export function Utilities() {
    function isJsonString(str) {
        return /^\s*(\{.*\}|\[.*\])\s*$/.test(str);
    }
    function testFunction() {
        return '';
    }
    return {
        isJsonString,
        testFunction
    };
}