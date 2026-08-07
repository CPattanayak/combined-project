const HtmlWebpackPlugin = require("html-webpack-plugin");
const { ModuleFederationPlugin } = require("webpack").container;
const path = require("path");

/**
 * DEV config — everything genuinely lives on localhost while you're
 * coding, so hardcoding these URLs is fine and simplest here.
 * Run with: npm start  (see package.json)
 */
module.exports = {
  entry: "./src/index.js",
  mode: "development",
  devServer: {
    port: 3000,
    historyApiFallback: true,
    headers: { "Access-Control-Allow-Origin": "*" },
  },
  output: {
    publicPath: "http://localhost:3000/",
    path: path.resolve(__dirname, "dist"),
  },
  resolve: { extensions: [".js", ".jsx"] },
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        exclude: /node_modules/,
        use: { loader: "babel-loader", options: { presets: ["@babel/preset-env", "@babel/preset-react"] } },
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "shell",
      filename: "remoteEntry.js",
      exposes: { "./keycloak": "./src/auth/keycloak" },
      remotes: {
        productMf: "productMf@http://localhost:3001/remoteEntry.js",
        orderMf: "orderMf@http://localhost:3002/remoteEntry.js",
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.3.1", eager: true },
        "react-dom": { singleton: true, requiredVersion: "^18.3.1", eager: true },
        "react-redux": { singleton: true, requiredVersion: "^9.1.2", eager: true },
        "@reduxjs/toolkit": { singleton: true, requiredVersion: "^2.2.6", eager: true },
        "react-router-dom": { singleton: true, requiredVersion: "^6.24.0", eager: true },
      },
    }),
    new HtmlWebpackPlugin({
      template: "./public/index.html",
      // FIX (see docs/RUNTIME_URL_FIX.md): absolute config.js URL, built
      // from the SAME publicPath as the JS bundle. Templated into
      // index.html via <%= htmlWebpackPlugin.options.CONFIG_JS_URL %>.
      // Must be absolute, not relative — this app uses
      // historyApiFallback for client-side routing, so index.html can
      // be loaded directly at an arbitrary path like /products, where
      // a relative or root-relative script src would resolve wrong.
      CONFIG_JS_URL: "http://localhost:3000/config.js",
    }),
  ],
};
