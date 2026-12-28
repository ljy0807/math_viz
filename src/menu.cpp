// menu.cpp：主功能菜单分发与程序入口实现
#include "menu.h"

using namespace std;

// 读取一个菜单选项：非法输入时清理流并重试，输入结束时返回 false，避免死循环。
static bool readChoice(int& choice)
{
    while (!(cin >> choice)) {
        if (cin.eof()) {
            return false;
        }
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        wa();
    }
    return true;
}

bool menu()
{
    head();
    int choice;
    ch();
    if (!readChoice(choice)) {
        return false; // 输入已结束，退出程序
    }
    switch (choice)
    {
    case 1:
        intro();
        return true;
    case 2:
        calculate_e();
        return true;
    case 3:
        int choice1;
        while (1)
        {
            pi_head();
            ch();
            if (!readChoice(choice1)) {
                break;
            }
            if (choice1 == 1)
                calculatePiLeibniz();
            else if (choice1 == 2)
                calculatePiCircumference();
            else if (choice1 == 3)
                break;
            else
                wa();
        }
        return true;
    case 4:
        int choice2;
        while (1)
        {
            matrix_head();
            ch();
            if (!readChoice(choice2)) {
                break;
            }
            if (choice2 == 1)
                mul();
            else if (choice2 == 2)
                add();
            else if (choice2 == 3)
                sub();
            else if (choice2 == 4)
                power();
            else if (choice2 == 5)
                transpose();
            else if (choice2 == 0)
                break;
            else
                wa();
        }
        return true;
    case 5:
        int choice3;
        while (1)
        {
            defint_head();
            ch();
            if (!readChoice(choice3)) {
                break;
            }
            if (choice3 == 1)
                def_int(x2);
            else if (choice3 == 2)
                def_int(sin_x);
            else if (choice3 == 3)
                def_int(cos_x);
            else if (choice3 == 4)
                def_int(tan_x);
            else if (choice3 == 5)
                def_int(ln_x);
            else if (choice3 == 6)
                def_int(ex);
            else if (choice3 == 0)
                break;
            else
                wa();
        }
        return true;
    case 6:
        int choice4;
        while (1)
        {
            diff_head();
            ch();
            if (!readChoice(choice4)) {
                break;
            }
            if (choice4 == 1)
                derivative(x2);
            else if (choice4 == 2)
                derivative(sin_x);
            else if (choice4 == 3)
                derivative(cos_x);
            else if (choice4 == 4)
                derivative(tan_x);
            else if (choice4 == 5)
                derivative(ln_x);
            else if (choice4 == 6)
                derivative(ex);
            else if (choice4 == 0)
                break;
            else
                wa();
        }

        return true;
    case 7:
        solveLinearSystem();
        return true;
    case 8:
        int choice5;
        while (1)
        {
            find_zerohead();
            ch();
            if (!readChoice(choice5)) {
                break;
            }
            if (choice5 == 1)
                find_zero(t1);
            else if (choice5 == 2)
                find_zero(t2);
            else if (choice5 == 3)
                find_zero(t3);
            else if (choice5 == 4)
                find_zero(t4);

            else if (choice5 == 0)
                break;
            else
                wa();
        }
        return true;
    case 9:
        int choice6;
        while (1)
        {
            findmp_head();
            ch();
            if (!readChoice(choice6)) {
                break;
            }
            if (choice6 == 1)
                find_extremum(f);
            else if (choice6 == 2)
                find_extremum(g);
            else if (choice6 == 3)
                find_extremum(h);
            else if (choice6 == 0)
                break;
            else
                wa();
        }
        return true;
    case 10:
        solve_quadratic_equation();
        return true;
    case 11:
        changeBase();
        return true;
    case 12:
        evaluateExpression();
        return true;
    case 0:
        return false;
    default:
        wa();
        return true;
    }
}

void displayMenu()
{
    if (main_menu())
        while (menu())
            ;
}
