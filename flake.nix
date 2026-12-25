{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
    flake-parts.url = "github:hercules-ci/flake-parts";
    treefmt-nix = {
      url = "github:numtide/treefmt-nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs =
    inputs@{
      flake-parts,
      treefmt-nix,
      ...
    }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      imports = [
        treefmt-nix.flakeModule
      ];

      systems = [
        "x86_64-linux"
      ];

      perSystem =
        {
          pkgs,
          lib,
          ...
        }:
        let
          inherit (pkgs) nodejs;

          npmFileset = lib.fileset.unions [
            ./package.json
            ./package-lock.json
          ];

          npmRoot = lib.fileset.toSource {
            root = ./.;
            fileset = npmFileset;
          };

          nodeModules = pkgs.importNpmLock.buildNodeModules {
            inherit
              nodejs
              npmRoot
              ;
          };

          tsFileset = lib.fileset.unions [
            npmFileset

            ./asset
            ./src

            ./.editorconfig
            ./.gitignore
            ./eslint.config.mjs
            ./icon-128.png
            ./icon-48.png
            ./icon-96.png
            ./icon.png
            ./icon.svg
            ./manifest.json.make.ts
            ./tsconfig.json
            ./web-ext-config.mjs
          ];

          tsRoot = lib.fileset.toSource {
            root = ./.;
            fileset = tsFileset;
          };

          # `manifest.json.make.ts`は通常はGoogleから検索ドメインの一覧を取得するが、
          # Nixのサンドボックスにはネットワークが無い。
          # checksではビルドの手順が通ることだけを確かめれば良いので、
          # 固定の一覧を環境変数経由で読ませる。
          supportedDomainsFixture = pkgs.writeText "supported_domains" ''
            .google.com
            .google.co.jp
          '';

          # npm run経由でスクリプト実行を簡単にするためのヘルパー。
          mkNpmCheck =
            name: scripts:
            pkgs.runCommand name
              {
                nativeBuildInputs = [
                  nodejs
                  pkgs.importNpmLock.hooks.linkNodeModulesHook
                ];
                npmDeps = nodeModules;
                GOOGLE_SUPPORTED_DOMAINS_FILE = supportedDomainsFixture;
              }
              ''
                cp -r ${tsRoot}/. .
                # node_modules自体をストアへのリンクにするのではなく、
                # devShellと同じく書き込み可能なディレクトリを作って中身をリンクする。
                linkNodeModulesHook
                ${lib.concatMapStringsSep "\n" (script: "npm run ${script}") scripts}
                touch $out
              '';
        in
        {
          treefmt.config = {
            projectRootFile = "flake.nix";
            programs = {
              actionlint.enable = true;
              deadnix.enable = true;
              nixf-diagnose.enable = true;
              nixfmt.enable = true;
              prettier.enable = true;
              shellcheck.enable = true;
              shfmt.enable = true;
              statix.enable = true;
              typos = {
                enable = true;
                # 綴りの誤りは報告するだけにして、書き換えさせない。
                # 固有名詞や識別子が別の語へ黙って書き換わると、
                # コーディングエージェントなどが変更に気付かず混乱する。
                # 報告を見て、本当の誤りなら手で直し、正しい表記なら_typos.tomlへ登録する。
                autoFix = false;
              };
              zizmor.enable = true;
            };
            settings.formatter = {
              editorconfig-checker = {
                command = pkgs.editorconfig-checker;
                includes = [ "*" ];
              };
              zizmor.options = [ "--pedantic" ];
            };
          };

          checks = {
            lint-eslint = mkNpmCheck "lint-eslint" [ "lint:eslint" ];
            lint-prettier = mkNpmCheck "lint-prettier" [ "lint:prettier" ];
            lint-tsc = mkNpmCheck "lint-tsc" [ "lint:tsc" ];
            # `lint:web-ext`は`build/firefox`を読むため、同じderivationの中で先にビルドする。
            # ビルド単体の検査もこれが兼ねる。
            build = mkNpmCheck "build" [
              "build"
              "lint:web-ext"
            ];
          };

          packages = {
            # flake.lockの管理バージョンをre-exportすることで安定した利用を促進。
            inherit (pkgs)
              nix-fast-build
              ;
          };

          devShells.default = pkgs.mkShell {
            buildInputs = with pkgs; [
              # treefmtで指定したプログラムの単体版。
              actionlint
              deadnix
              editorconfig-checker
              nixf-diagnose
              nixfmt
              prettier
              shellcheck
              shfmt
              statix
              typos
              zizmor

              # nixの関連ツール。
              nix-fast-build

              # GitHub関連ツール。
              gh

              # Node.js
              nodejs
            ];
            packages = [ pkgs.importNpmLock.hooks.linkNodeModulesHook ];
            npmDeps = nodeModules;
          };
        };
    };

  nixConfig = {
    extra-substituters = [
      "https://cache.nixos.org/"
      "https://niks3-public.ncaq.net/"
      "https://ncaq.cachix.org/"
      "https://nix-community.cachix.org/"
    ];
    extra-trusted-public-keys = [
      "cache.nixos.org-1:6NCHdD59X431o0gWypbMrAURkbJ16ZPMQFGspcDShjY="
      "niks3-public.ncaq.net-1:e/B9GomqDchMBmx3IW/TMQDF8sjUCQzEofKhpehXl04="
      "ncaq.cachix.org-1:XF346GXI2n77SB5Yzqwhdfo7r0nFcZBaHsiiMOEljiE="
      "nix-community.cachix.org-1:mB9FSh9qf2dCimDSUo8Zy7bkq5CX+/rkCWyvRCYg3Fs="
    ];
  };
}
