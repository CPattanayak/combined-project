const HtmlWebpackPlugin = require("html-webpack-plugin");
const { ModuleFederationPlugin } = require("webpack").container;
const path = require("path");

module.exports = {
  entry: "./src/index.js",
  mode: "development",
  devServer: {
    port: 3001,
    headers: { "Access-Control-Allow-Origin": "*" },
  },
  output: {
    publicPath: "http://localhost:3001/",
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
      name: "productMf",
      filename: "remoteEntry.js",
      exposes: { "./ProductApp": "./src/bootstrap/ProductApp" },
      remotes: {
        shell: "shell@http://localhost:3000/remoteEntry.js",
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
      CONFIG_JS_URL: "http://localhost:3001/config.js",
    }),
  ],
};
