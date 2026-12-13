<?php

declare(strict_types=1);

namespace Acms\Plugins\FieldGroupPlus;

use ACMS_App;
use Acms\Services\Common\HookFactory;
use Acms\Services\Common\InjectTemplate;

/**
 * カスタムフィールドグループの入力を便利にする管理画面用 JS を読み込む。
 * テンプレートは触らず、JS がフィールドグループ（.js-fieldgroup-sortable）を見つけて機能を足す。
 */
class ServiceProvider extends ACMS_App
{
    /** @var string */
    public $version = '0.1.0';

    /** @var string */
    public $name = 'Field Group Plus';

    /** @var string */
    public $author = 'com.appleple';

    /** @var bool */
    public $module = false;

    /** @var false|string */
    public $menu = 'field_group_plus_index';

    /** @var string */
    public $desc = 'カスタムフィールドグループに、前に追加・メディアの複数選択・CSV の読み込みと書き出しを足します。';

    public function init(): void
    {
        if (!defined('ADMIN') || !ADMIN) {
            return;
        }
        if (ADMIN === 'app_field_group_plus_index') {
            $inject = InjectTemplate::singleton();
            $inject->add('admin-main', PLUGIN_DIR . 'FieldGroupPlus/template/index.html');
            $inject->add('admin-topicpath', PLUGIN_DIR . 'FieldGroupPlus/template/topicpath.html');
            return;
        }
        // ブログの設定（除外するグループ）は init() の時点ではまだ読めないので、ページを組み立てた後のフックで読み込ませる
        HookFactory::singleton()->attach('FieldGroupPlusHook', new Hook());
    }

    public function checkRequirements(): bool
    {
        return true;
    }

    public function install(): void
    {
    }

    public function uninstall(): void
    {
    }

    public function update(): bool
    {
        return true;
    }

    public function activate(): bool
    {
        return true;
    }

    public function deactivate(): bool
    {
        return true;
    }
}
