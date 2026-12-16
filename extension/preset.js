// The order of the second restore pass differs between the two double modes.
async function loadPreset(mode) {
  const restore = mode.startsWith("A") ? "Restore_CNN_" : "Restore_CNN_Soft_";
  const names = ["Clamp_Highlights", restore + "VL", "Upscale_CNN_x2_VL"];
  if (mode === "A+A") names.push(restore + "M");
  names.push("AutoDownscalePre_x2", "AutoDownscalePre_x4");
  if (mode === "B+B") names.push(restore + "M");
  names.push("Upscale_CNN_x2_M");

  const sources = await Promise.all(names.map(async name => {
    const response = await fetch(browser.runtime.getURL("shaders/" + name + ".glsl"));
    if (!response.ok) throw Error(name);
    return response.text();
  }));
  const passes = sources.flatMap(source => source.split("//!DESC").slice(1).map(body => {
    const tag = key => body.match(new RegExp("//!" + key + " (.+)"))?.[1].trim();
    return {
      inputs: [...new Set(Array.from(body.matchAll(/\/\/!BIND (\w+)/g),
        match => match[1] === "HOOKED" ? "MAIN" : match[1]))],
      output: tag("SAVE") || "MAIN",
      stage: tag("HOOK"),
      body: body.slice(body.indexOf("\n")).replaceAll("HOOKED_", "MAIN_"),
      condition: tag("WHEN"),
      width: tag("WIDTH"),
      height: tag("HEIGHT")
    };
  }));
  return passes.filter(p => p.stage === "MAIN").concat(passes.filter(p => p.stage === "PREKERNEL"));
}

// Evaluate only the dimension expressions used by the bundled mpv shaders.
function dimension(expression, images) {
  const stack = [];
  for (const token of expression.split(/\s+/)) {
    if (token in operations) {
      const right = stack.pop();
      stack.push(operations[token](stack.pop(), right));
    } else if (Number.isFinite(Number(token))) {
      stack.push(Number(token));
    } else {
      const [name, axis] = token.split(".");
      stack.push(images[name][axis]);
    }
  }
  return stack.pop();
}

const operations = {
  "/": (a, b) => a / b, "*": (a, b) => a * b,
  ">": (a, b) => Number(a > b), "<": (a, b) => Number(a < b)
};
