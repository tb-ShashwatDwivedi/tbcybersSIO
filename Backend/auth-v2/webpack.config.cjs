const path = require('path');
const webpack = require('webpack');
const CopyWebpackPlugin = require('copy-webpack-plugin');

/**
 * Native addons (argon2) cannot be fully inlined — node-gyp-build resolves .node
 * binaries relative to the package directory at runtime. Those packages are
 * externalized and copied into dist/node_modules by CopyWebpackPlugin.
 */
const NATIVE_RUNTIME_PACKAGES = [
  'argon2',
  '@phc/format',
  'node-gyp-build',
];

const nativeExternals = NATIVE_RUNTIME_PACKAGES.reduce((acc, pkg) => {
  acc[pkg] = `commonjs2 ${pkg}`;
  return acc;
}, {});

module.exports = {
  target: 'node',
  mode: process.env.WEBPACK_MODE || 'production',
  entry: './src/server.js',

  output: {
    filename: 'bundle.js',
    path: path.resolve(__dirname, 'dist'),
    clean: true,
    library: {
      type: 'commonjs2',
    },
    chunkFormat: false,
  },

  externals: {
    ...nativeExternals,
  },

  ignoreWarnings: [
    /Critical dependency: the request of a dependency is an expression/,
    /Can't resolve 'pg-native'/,
  ],

  module: {
    rules: [
      {
        test: /\.node$/,
        loader: 'node-loader',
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
    new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
    new CopyWebpackPlugin({
      patterns: [
        { from: '.env', to: '.env', noErrorOnMissing: true, toType: 'file' },
        {
          from: path.resolve(__dirname, 'package.json'),
          to: 'package.json',
          transform(content) {
            const pkg = JSON.parse(content.toString());
            return JSON.stringify(
              {
                name: pkg.name,
                version: pkg.version,
                private: true,
                type: 'commonjs',
                main: 'bundle.js',
              },
              null,
              2
            );
          },
        },
        {
          from: 'node_modules/argon2/argon2.cjs',
          to: 'node_modules/argon2/argon2.cjs',
          noErrorOnMissing: false,
        },
        {
          from: 'node_modules/argon2/package.json',
          to: 'node_modules/argon2/package.json',
          noErrorOnMissing: false,
        },
        {
          from: 'node_modules/argon2/prebuilds',
          to: 'node_modules/argon2/prebuilds',
          noErrorOnMissing: false,
        },
        {
          from: 'node_modules/@phc/format',
          to: 'node_modules/@phc/format',
          noErrorOnMissing: false,
        },
        {
          from: 'node_modules/node-gyp-build',
          to: 'node_modules/node-gyp-build',
          noErrorOnMissing: false,
        },
        {
          from: 'node_modules/swagger-ui-dist',
          to: 'node_modules/swagger-ui-dist',
          noErrorOnMissing: true,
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
    extensionAlias: {
      '.js': ['.js', '.cjs', '.mjs'],
    },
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
