const { composePlugins, withNx } = require('@nx/webpack');

// Nx plugins for webpack.
module.exports = composePlugins(withNx(), (config) => {
  // Keep node_modules external rather than bundling them. Packages like
  // @xenova/transformers (onnxruntime native bindings, wasm) and pdf-parse use
  // dynamic requires that webpack can't bundle reliably — they must be resolved
  // from node_modules at runtime.
  const externals = Array.isArray(config.externals)
    ? config.externals
    : config.externals
    ? [config.externals]
    : [];

  externals.push(({ request }, callback) => {
    // Externalise any bare module specifier (not a relative/absolute path).
    if (request && /^[@a-zA-Z]/.test(request) && !request.startsWith('.')) {
      return callback(null, 'commonjs ' + request);
    }
    callback();
  });

  config.externals = externals;
  return config;
});
