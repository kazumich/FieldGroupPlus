<?php

declare(strict_types=1);

namespace Acms\Plugins\FieldGroupPlus;

use Acms\Services\Facades\Asset;
use Acms\Services\Facades\Config;

class Hook
{
    /**
     * 管理画面に JS を読み込ませる。除外するグループ名は、JS より先に window へ渡す。
     * アセットはこのあと main.php が出力するので、ページを組み立てた後のこのフックで登録しても間に合う
     *
     * @param string $res
     */
    public function afterBuild(&$res): void
    {
        $file = __DIR__ . '/assets/index.js';
        if (!is_file($file)) {
            return;
        }
        $json = json_encode(
            ['exclude' => $this->excludedGroups()],
            JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
        );
        if ($json === false) {
            return;
        }
        Asset::inlineScript('field-group-plus-settings', 'window.FieldGroupPlusSettings = ' . $json . ';', [
            'position' => 'body_end',
        ]);
        Asset::script('field-group-plus', '/' . DIR_OFFSET . 'extension/plugins/FieldGroupPlus/assets/index.js', [
            'position' => 'body_end',
            'attrs' => ['type' => 'module'],
            'deps' => ['field-group-plus-settings'],
            'version' => (string) filemtime($file),
        ]);
    }

    /**
     * 設定「対象から外すグループ」を、先頭の @ を外したグループ名の配列にする（1 行に 1 つ）
     *
     * @return list<string>
     */
    private function excludedGroups(): array
    {
        // 設定画面（Admin_Config）はブログの設定に保存する。config() はコンフィグセットの値を返すので、ブログの設定を直接読む
        $config = Config::loadDefaultField();
        $config->overload(Config::loadBlogConfig(BID));
        $value = $config->get('field_group_plus_exclude', '');
        $names = [];
        foreach (preg_split('/\R/', is_string($value) ? $value : '') ?: [] as $line) {
            $name = ltrim(trim($line), '@');
            if ($name !== '') {
                $names[] = $name;
            }
        }
        return $names;
    }
}
