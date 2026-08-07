const HtmlWebpackPlugin = require("html-webpack-plugin");
const { ModuleFederationPlugin } = require("webpack").container;
const path = require("path");

// Injected at Docker build time — see product-mf/Dockerfile ARG/ENV lines.
// NOTE: PRODUCT_API_URL is intentionally NOT here — see
// docs/RUNTIME_URL_FIX.md. It comes from public/config.js at runtime.
const PRODUCT_MF_PUBLIC_URL = process.env.PRODUCT_MF_PUBLIC_URL || "https://myapp.com/product-mf/";
const SHELL_URL = process.env.SHELL_URL || "https://myapp.com/remoteEntry.js";

module.exports = {
  entry: "./src/index.js",
  mode: "production",
  output: {
    publicPath: PRODUCT_MF_PUBLIC_URL,
    path: path.resolve(__dirname, "dist"),
    filename: "[name].[contenthash].js",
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
      name: "productMf",
      filename: "remoteEntry.js",
      exposes: { "./ProductApp": "./src/bootstrap/ProductApp" },
      remotes: {
        shell: `shell@${SHELL_URL}`,
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.3.1" },
        "react-dom": { singleton: true, requiredVersion: "^18.3.1" },
        "react-redux": { singleton: true, requiredVersion: "^9.1.2" },
        "@reduxjs/toolkit": { singleton: true, requiredVersion: "^2.2.6" },
        "react-router-dom": { singleton: true, requiredVersion: "^6.24.0" },
      },
    }),
    new HtmlWebpackPlugin({
      template: "./public/index.html",
      // See shell-app/webpack.dev.js for the full explanation.
      CONFIG_JS_URL: `${PRODUCT_MF_PUBLIC_URL}config.js`,
    }),
  ],
};
