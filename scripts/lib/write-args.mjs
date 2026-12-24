// Only call from CLI entry points, before reading configuration or loading a signer.
export function shouldRunWriteCommand(command) {
  const args = process.argv.slice(2);
  const acceptsUri = command === "mint";
  const usage = `Usage: npm run ${command}${acceptsUri ? " [-- <token-uri>]" : ""}`;
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
    console.log(usage);
    return false;
  }
  // npm consumes --dry-run before the argument separator but still runs the script.
  if (process.env.npm_config_dry_run === "true" || args.includes("--dry-run")) {
    console.error(`${command} does not support --dry-run. ${usage}`);
    process.exitCode = 1;
    return false;
  }
  if (args.length > (acceptsUri ? 1 : 0) || args[0]?.startsWith("-")) {
    console.error(`Unexpected arguments. ${usage}`);
    process.exitCode = 1;
    return false;
  }
  if (acceptsUri && args[0] === "") {
    console.error(`Token URI must not be empty. ${usage}`);
    process.exitCode = 1;
    return false;
  }
  return true;
}
