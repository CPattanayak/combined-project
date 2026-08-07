const HtmlWebpackPlugin = require("html-webpack-plugin");
const { ModuleFederationPlugin } = require("webpack").container;
const path = require("path");

/**
 * PROD config — NOTHING is hardcoded to localhost. Every URL comes from
 * environment variables, injected at Docker build time (see Dockerfile's
 * ARG/ENV lines) so the SAME image can be deployed to staging, prod,
 * or anywhere else just by changing these values — no code changes,
 * no rebuild of application logic, only a different set of URLs baked
 * in at build time.
 *
 * NOTE: this only applies to Module Federation remote URLs. KEYCLOAK_URL
 * / PRODUCT_API_URL / ORDER_API_URL are deliberately NOT build-time here
 * — see docs/RUNTIME_URL_FIX.md. Those come from public/config.js at
 * runtime instead, so this exact same build can be promoted from QA to
 * prod unmodified; only config.js changes at deploy time.
 */
const SHELL_PUBLIC_URL = process.env.SHELL_PUBLIC_URL || "https://myapp.com/";
const PRODUCT_MF_URL = process.env.PRODUCT_MF_URL || "https://myapp.com/product-mf/remoteEntry.js";
const ORDER_MF_URL = process.env.ORDER_MF_URL || "https://myapp.com/order-mf/remoteEntry.js";

module.exports = {
  entry: "./src/index.js",
  mode: "production",
  output: {
    publicPath: SHELL_PUBLIC_URL,
    path: path.resolve(__dirname, "dist"),
    filename: "[name].[contenthash].js", // cache-busting: filename changes when content changes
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
        productMf: `productMf@${PRODUCT_MF_URL}`,
        orderMf: `orderMf@${ORDER_MF_URL}`,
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
      // See shell-app/webpack.dev.js for the full explanation of why
      // this must be absolute + derived from publicPath, not relative.
      CONFIG_JS_URL: `${SHELL_PUBLIC_URL}config.js`,
    }),
  ],
};
