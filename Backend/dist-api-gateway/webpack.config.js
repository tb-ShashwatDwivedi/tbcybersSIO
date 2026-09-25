const path = require('path');
const webpack = require('webpack');
const { Compilation, sources } = webpack;
const CopyWebpackPlugin = require('copy-webpack-plugin');

/** Bundled svg-captcha uses ../fonts; copy puts font at dist/fonts next to bundle.js. */
class CaptchaFontPathPlugin {
  apply(compiler) {
    compiler.hooks.compilation.tap('CaptchaFontPathPlugin', (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: 'CaptchaFontPathPlugin',
          stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE,
        },
        () => {
          const filename = compilation.options.output.filename;
          const asset = compilation.getAsset(filename);
          if (!asset) return;
          const source = asset.source.source().toString();
          const updated = source.replace(
            /\.\.[\\/]fonts[\\/]Comismsh\.ttf/g,
            'fonts/Comismsh.ttf'
          );
          compilation.updateAsset(filename, new sources.RawSource(updated));
        }
      );
    });
  }
}

module.exports = {
  target: 'node',
  mode: process.env.WEBPACK_MODE || 'production',
  entry: './src/index.js',

  output: {
    filename: 'bundle.js',
    path: path.resolve(__dirname, 'dist'),
    clean: true,
    libraryTarget: 'commonjs2',
  },

  externalsPresets: { node: true },

  ignoreWarnings: [
    /Critical dependency: the request of a dependency is an expression/,
    /Can't resolve 'pg-native'/,
  ],

  module: {
    rules: [
      {
        test: /\.node$/,
        use: 'node-loader',
        include: /node_modules/,
      },
    ],
  },

  plugins: [
    new webpack.IgnorePlugin({
      resourceRegExp: /^pg-native$/,
    }),
    new webpack.EnvironmentPlugin({
      NODE_ENV: process.env.NODE_ENV || 'production',
    }),
    new CaptchaFontPathPlugin(),
    new CopyWebpackPlugin({
      patterns: [
        { from: '.env', to: '.env', noErrorOnMissing: true, toType: 'file' },
        { from: 'package.json', to: 'package.json', noErrorOnMissing: true },
        { from: 'src/docs/swagger', to: 'docs/swagger', noErrorOnMissing: true },
        {
          from: 'node_modules/svg-captcha/fonts/Comismsh.ttf',
          to: 'fonts/Comismsh.ttf',
          toType: 'file',
        },
      ],
    }),
  ],

  optimization: {
    minimize: false,
    splitChunks: false,
  },

  resolve: {
    extensions: ['.js', '.json', '.node'],
  },

  stats: {
    colors: true,
    warnings: false,
  },

  node: {
    __dirname: false,
    __filename: false,
  },

  devtool: 'source-map',
};
