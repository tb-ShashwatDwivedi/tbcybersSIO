const path = require('path');
const nodeExternals = require('webpack-node-externals');

module.exports = {
  target: 'node',
  mode: 'production',

  entry: './src/index.js',

  output: {
    filename: 'bundle.js',
    path: path.resolve(__dirname, 'dist'),
    clean: true,
  },

  // Exclude all node_modules, let Node load them natively
  // externals: [
  //   nodeExternals({
  //     allowlist: [/\.node$/], // ⬅️ allow .node files to be required directly
  //   }),
  // ],

  module: {
    rules: [
      {
        test: /\.node$/,
        use: 'node-loader',
        include: /node_modules/,
      },
    ],
  },

  resolve: {
    extensions: ['.js', '.json', '.node'],
  },
};
